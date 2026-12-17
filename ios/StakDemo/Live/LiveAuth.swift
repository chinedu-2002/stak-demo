import Foundation

/// The auth pages' live steps (design 10.3), used only when LiveConfig.available: Create account makes a website
/// account and sends its verification link, Sign in signs in to one, the verification page asks whether the link
/// was opened, Forgot password sends Firebase's reset email. Without the config file every page keeps its demo
/// behaviour. Answers arrive on the main queue. Mirrors android ui/live/LiveAuth.kt.
enum LiveAuth {
	/// The reserved demo pair (design 10.3; the owner confirms it): it opens the authored persona offline, the way
	/// every sign-in did before the live build - it is the pair the device walks type. Any other email and
	/// password sign in to the website's account system.
	static func isDemoPair(email: String, password: String) -> Bool {
		email.trimmingCharacters(in: .whitespaces).lowercased() == "nedu@stak.app" && password == "demo1234"
	}

	/// The account the verification page waits on: its uid, whether it was created here, and whether its email is
	/// verified now. Kept beside the session (AuthSession, UserDefaults stak.auth.pending.*) and no longer in this
	/// process (lead ruling L2, 2026-11-16): a verification page reopened after the app was closed (OnboardingDraft,
	/// P14) found none, and a verified email sign-up then finished as a local account. Gone with every sign-in and
	/// sign-out (Session clears it where it clears OnboardingDraft) and with `forget()`.
	private static var pendingUid: String? { AuthSession.pendingUid }
	private static var pendingCreated: Bool { AuthSession.pendingCreated }
	private static var pendingVerified: Bool { AuthSession.pendingVerified }

	/// A page's word on whether it is still on screen (finish brief 2, A4/I8). Sign in and Forgot password each keep
	/// one: `left` is set in the page's onDisappear and cleared in its onAppear, and an answer that lands after the
	/// page was left is discarded - a sign-in before any of it is kept (`signIn`), a reset before its page reacts.
	/// Create account and the live verification page keep one too (finish brief 3, I3 and I4): a sign-up's answer
	/// still keeps its account (`signUp`) and only the left page's own reaction is skipped; a left verification page's
	/// answer does nothing at all (`checkVerified`, `resendVerification`).
	/// Android needs none: its page's coroutine scope cancels the call when the page leaves - for Create account only
	/// the page's wait, since its sign-up runs in League's scope (android LiveAuth.signUp, League.background).
	final class PageWatch {
		var left = false
	}

	/// How Create account ended.
	enum SignUpOutcome {
		/// The verification page: a new account whose link just went out (when that send failed the page arrives saying
		/// so: finish brief 3, A7) - or this phone's own pending sign-up, signed in to again and still unverified (no new
		/// email goes out by itself: the page has its Resend link).
		case verify
		/// This phone's own pending sign-up, signed in to again, its address verified already: on as the verification
		/// page goes on for a verified new account (01 Welcome, C5, 2026-11-21).
		case verified
		case failed(FirebaseAuthRest.Failure)
	}

	/// Create account: the website account, its session kept unverified, and the verification email (a send that
	/// fails is what Resend link is for; the verification page arrives saying that it failed - finish brief 3, A7).
	/// An account made here keeps its session and its pending "created" marker on the phone whether or not the page
	/// is still up when the answer lands: only the page's own reaction is skipped then - by the page, once it was left
	/// (its PageWatch; finish brief 3, I3), and its push by the router too (RootFlowView; finish brief 2, A4/I8). The
	/// one answer not kept is that of a phone that has moved on to another account meanwhile (`keepsSignUp`).
	/// EMAIL_EXISTS for this phone's own pending sign-up (finish brief 2, A5/I9) - Back from the verification page (on
	/// android also from 01 Welcome, which has no back control here), or a resumed flow, then Create account with the
	/// same address - is no dead end: the typed
	/// address and password sign in to it and the flow goes on as a new account's (`resumePendingSignUp`).
	/// Sign-ups run one at a time (finish brief 3, I3; android LiveAuth's `signingUp` Mutex): a second tap - from a
	/// Create account page left and opened again while the first answer was still out - waits for that answer and
	/// the session it kept, then runs. Side by side, a second address's account was made at Firebase and dropped on
	/// the phone (`keepsSignUp` saw the first one's session arrive meanwhile), and that address then answered "An
	/// account with this email already exists": a dead end.
	static func signUp(email: String, password: String, _ done: @escaping (SignUpOutcome) -> Void) {
		let start: () -> Void = {
			LiveAuth.runSignUp(email: email, password: password) { outcome in
				// This sign-up is over: the next one waiting starts - it reads the session this one just kept - and this
				// one's page hears its answer (android releases the Mutex before its caller has the result).
				LiveAuth.signUpOver()
				done(outcome)
			}
		}
		guard !signingUp else {
			signUpsWaiting.append(start)
			return
		}
		signingUp = true
		start()
	}

	/// A sign-up is out (I3): the next one waits in `signUpsWaiting`, in the order tapped. Main queue only, as every
	/// answer here.
	private static var signingUp = false
	private static var signUpsWaiting: [() -> Void] = []

	/// The sign-up that just answered is over (I3): the next one waiting runs, or none is out any more.
	private static func signUpOver() {
		guard !signUpsWaiting.isEmpty else {
			signingUp = false
			return
		}
		let next: () -> Void = signUpsWaiting.removeFirst()
		next()
	}

	/// One sign-up from request to answer; `signUp` runs them one at a time. Every path ends in `done`, once: that is
	/// what lets the next one start.
	private static func runSignUp(email: String, password: String, _ done: @escaping (SignUpOutcome) -> Void) {
		let before: String? = AuthSession.uid
		FirebaseAuthRest.signUp(email: email, password: password) { result in
			switch result {
			case .success(let tokens):
				guard LiveAuth.keepsSignUp(signedIn: Session.shared.signedIn, uidAtStart: before, uidNow: AuthSession.uid) else {
					// The phone is another account's by now: no page is left waiting on this one, and none may open on it.
					done(.failed(.other("moved on")))
					return
				}
				AuthSession.save(tokens, verified: false)
				AuthSession.markPending(uid: tokens.uid, created: true)
				FirebaseAuthRest.sendVerification(idToken: tokens.idToken) { failure in
					// A7 (1): whether this first link went out is kept for the verification page (`firstSendFailure`).
					LiveAuth.noteFirstSend(uid: tokens.uid, failure)
					done(.verify)
				}
			case .failure(let failure):
				if LiveAuth.resumesPendingSignUp(failure: failure, pendingCreated: AuthSession.pendingCreated, pendingEmail: AuthSession.email, typedEmail: email) {
					LiveAuth.resumePendingSignUp(email: email, password: password, done)
				} else {
					done(.failed(failure))
				}
			}
		}
	}

	// MARK: - What the live auth pages decide (finish brief 2, A4 to A7 and A10; finish brief 3, A5 and A7; finish
	// brief 4, A3): pure functions here and below (`gone`, `stillTheCallsSession`, `verificationLine`,
	// `firstSendFailure`, `opening`, `noLinkYet`, `noLinkAfterFirstSend`, `noLinkAfterSentOrVerified`,
	// `verificationSubtitle`, `notVerifiedLine`, `resetAddress`, `deleteForgetsLiveUid`), name for name android's
	// LiveAuthRules (ui/live/LiveAuthRules.kt), where the JVM tests check each one; iOS has no test target.

	/// A4: Create account's answer arrived - is the account it made this phone's to keep? An account made at Firebase
	/// keeps its session and its "created" mark even when the page that asked is gone. The one answer that is dropped
	/// is the one a phone that has moved on would be damaged by: it signed in to an account meanwhile, or took
	/// another live session (a sign-in waiting on its own link), and that account's tokens are not this answer's to
	/// overwrite. `uidAtStart` is the session the phone held when the request left, nil for none.
	/// A signed-out phone that holds NO session by then has no other account to protect, whatever it held when the
	/// request left (review, 2026-11-16; finish brief 3, I1): the pending sign-up it left with was forgotten meanwhile -
	/// the verification page, on its way out, learned that it was deleted (A6, LiveAuth.forgetGone), or a sign-in and a
	/// sign-out came between. Dropping the answer there left the new account at Firebase with nothing of it on the
	/// phone - what A4 rules out - and "An account with this email already exists" as the form's next answer.
	static func keepsSignUp(signedIn: Bool, uidAtStart: String?, uidNow: String?) -> Bool {
		!signedIn && (uidNow == nil || uidNow == uidAtStart)
	}

	/// A5: two typed addresses name one account - trimmed, whatever the case. An empty one names none.
	static func sameAddress(_ first: String, _ second: String) -> Bool {
		let one: String = first.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
		let two: String = second.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
		return !one.isEmpty && one == two
	}

	/// A5: Create account answered `failure` - is the account that already exists this phone's own sign-up, still
	/// waiting? Yes when the answer is EMAIL_EXISTS and the phone holds a pending sign-up marked "created" (never a
	/// returning account's) for the typed address.
	static func resumesPendingSignUp(failure: FirebaseAuthRest.Failure, pendingCreated: Bool, pendingEmail: String, typedEmail: String) -> Bool {
		failure == .emailExists && pendingCreated && LiveAuth.sameAddress(pendingEmail, typedEmail)
	}

	/// A5: the sign-in that picks the pending sign-up up again, `signIn` its failure or nil - nil back = it is that
	/// account, go on. A wrong password, an account that is not the pending one (another uid) or any other refusal
	/// leaves Create account's own answer standing: "An account with this email already exists" under the email
	/// field, as before. No answer at all is the page's network line.
	static func resumeRefusal(signIn: FirebaseAuthRest.Failure?, pendingUid: String?, signedInUid: String?) -> FirebaseAuthRest.Failure? {
		if signIn == .network { return .network }
		if signIn != nil { return .emailExists }
		guard let pendingUid, !pendingUid.isEmpty, signedInUid == pendingUid else { return .emailExists }
		return nil
	}

	/// A5: is the picked-up account's address verified? What accounts:lookup just said; when its answer could not be
	/// read, what the phone knew already. Verified goes straight on as the verification page continues a verified new
	/// account; not verified opens that page, with no email sent by itself.
	static func resumedVerified(lookedUp: Bool?, sessionVerified: Bool) -> Bool {
		lookedUp ?? sessionVerified
	}

	/// A5, steps 1 and 2: Create account answered EMAIL_EXISTS and the account that exists is this phone's own
	/// pending sign-up. It used to end on "An account with this email already exists", and Sign in, the only way on,
	/// finished it as a returning account with the quiz answers dropped. Now the typed address and password sign in:
	/// when that is the pending account (the same uid), its session is kept with the fresh tokens and its mark stays
	/// "created" - never "returning" - and it goes on as a new account does: to the verification page while the
	/// address is not verified, with no email sent by itself (the page's Resend link is there), or straight on, as
	/// that page continues a verified new account, when it is. The fresh token already carries the email_verified
	/// claim, so nothing is refreshed. Mirrors android LiveAuth.resumePendingSignUp.
	private static func resumePendingSignUp(email: String, password: String, _ done: @escaping (SignUpOutcome) -> Void) {
		let pending: String? = AuthSession.pendingUid
		FirebaseAuthRest.signIn(email: email, password: password) { result in
			switch result {
			case .failure(let failure):
				done(.failed(LiveAuth.resumeRefusal(signIn: failure, pendingUid: pending, signedInUid: nil) ?? .emailExists))
			case .success(let tokens):
				// Another account answers to this address now: its tokens are not kept.
				if let refusal = LiveAuth.resumeRefusal(signIn: nil, pendingUid: pending, signedInUid: tokens.uid) {
					done(.failed(refusal))
					return
				}
				FirebaseAuthRest.lookup(idToken: tokens.idToken) { lookup in
					var lookedUp: FirebaseAuthRest.Account? = nil
					switch lookup {
					case .failure(let failure):
						// No answer: the page's network line. Any other answer that cannot be read: what the phone knew.
						if failure == .network {
							done(.failed(.network))
							return
						}
					case .success(let account):
						lookedUp = account
					}
					// The phone moved on while the two calls were out (a sign-in, another session), or the pending
					// sign-up is no longer there (a social pill, a session forgotten): this account's are left alone.
					guard LiveAuth.keepsSignUp(signedIn: Session.shared.signedIn, uidAtStart: pending, uidNow: AuthSession.uid), AuthSession.pendingCreated else {
						done(.failed(.emailExists))
						return
					}
					let verified: Bool = LiveAuth.resumedVerified(lookedUp: lookedUp?.emailVerified, sessionVerified: AuthSession.verified)
					// The same account's fresh tokens; the pending mark is not touched, so it stays "created".
					AuthSession.save(tokens, verified: verified)
					// Not verified: the page opens again, and says whether a link went out (finish brief 4, I3: that note
					// is not one-shot).
					guard verified else {
						done(.verify)
						return
					}
					// Verified: this account needs no link any more (finish brief 4, I3).
					AuthSession.noLinkUid = LiveAuth.noLinkAfterSentOrVerified(noteUid: AuthSession.noLinkUid, uid: tokens.uid)
					// As "Verify email" leaves a new account it found verified (checkVerified): its own email and month
					// joined, and the mark Profile setup's Proceed reads (takeVerifiedSignUp).
					if let lookedUp { LiveAuth.adopt(lookedUp, returning: false) }
					AuthSession.markPendingVerified()
					done(.verified)
				}
			}
		}
	}

	/// How a live sign-in ended.
	enum SignInOutcome {
		/// Verified: Session.signInLive has run - Home Main.
		case signedIn
		/// Not verified yet: a new link went out - the verification page (when that send failed the page arrives saying
		/// so: finish brief 3, A7).
		case verify
		case failed(FirebaseAuthRest.Failure)
	}

	/// Sign in with a website account (design 10.3): verified -> the live session; unverified -> a fresh link and
	/// the verification page, then Home Main.
	/// `page` is Sign in's own word that it is still on screen (`PageWatch`; finish brief 2, A4/I8): an answer that
	/// lands after the page was left is discarded before anything of it is kept - no session, no sign-in, no push -
	/// as android's page scope cancels its call. Once an unverified account's session is kept, a page left while its
	/// link is being sent only skips the push.
	static func signIn(email: String, password: String, page: PageWatch, _ done: @escaping (SignInOutcome) -> Void) {
		FirebaseAuthRest.signIn(email: email, password: password) { result in
			guard !page.left else { return }
			switch result {
			case .failure(let failure):
				done(.failed(failure))
			case .success(let tokens):
				FirebaseAuthRest.lookup(idToken: tokens.idToken) { lookup in
					guard !page.left else { return }
					switch lookup {
					case .failure(let failure):
						// A session that ended between the two calls is not this form's to explain (accountGone as
						// sessionOver always was: lead ruling L3 split USER_NOT_FOUND out of it, 2026-11-16).
						let over: Bool = failure == .sessionOver || failure == .accountGone
						done(.failed(over ? .other("lookup") : failure))
					case .success(let account):
						AuthSession.save(tokens, verified: account.emailVerified)
						if account.emailVerified {
							// Verified: whatever its first send once did, this account needs no link now (finish brief 4, I3).
							AuthSession.noLinkUid = LiveAuth.noLinkAfterSentOrVerified(noteUid: AuthSession.noLinkUid, uid: tokens.uid)
							LiveAuth.adopt(account, returning: true)
							Session.shared.signInLive(uid: tokens.uid, created: false)
							done(.signedIn)
						} else {
							AuthSession.markPending(uid: tokens.uid, created: false)
							FirebaseAuthRest.sendVerification(idToken: tokens.idToken) { failure in
								// A7 (1): whether this first link went out is kept for the verification page, whatever
								// became of this one (`firstSendFailure`).
								LiveAuth.noteFirstSend(uid: tokens.uid, failure)
								guard !page.left else { return }
								done(.verify)
							}
						}
					}
				}
			}
		}
	}

	/// What "Verify email" found.
	enum CheckOutcome {
		case verified
		case notYet
		/// The call failed, and why: the page's line for it is `verificationLine`'s (finish brief 3, I5 = A7 (2)).
		case failed(FirebaseAuthRest.Failure)
		/// The account no longer exists (finish brief 2, A6/I10): its pending sign-up and its session are forgotten by
		/// now, and the page goes back to where creating again works.
		case gone
	}

	/// Verify email: was the link in the email opened? When it was, the ID token is refreshed so the API sees
	/// email_verified (the old token still says false and would be refused, design 10.3); a returning account then
	/// signs in, and a new one goes on with onboarding (Profile setup's Proceed signs it in, Session.signIn).
	/// An account that no longer exists - a pending sign-up older than 24 hours is deleted by the backend's cleanup -
	/// answers `.gone`, never the connection line (finish brief 2, A6/I10; `learnGone`).
	/// Finish brief 3. `page` is the verification page's own word that it is still on screen (`PageWatch`; I4): an
	/// answer that lands after the page was left does nothing - nothing is marked verified, nobody is signed in, no
	/// session is forgotten and the page is not told - as android's page scope cancels its call. It used to sign a
	/// returning account in, and put Home in the flow's place, after the user had gone back. The session must also
	/// still be the one the check started with before anything of it is marked or signed in (`stillTheCallsSession`;
	/// I7 = A5): a sign-up answering late, with a new and unverified account's session, could be marked verified or
	/// signed in on the strength of another account's lookup. And a failure comes back with its reason (I5 = A7):
	/// only no answer is a connection to check.
	static func checkVerified(page: PageWatch, _ done: @escaping (CheckOutcome) -> Void) {
		let owner: String? = AuthSession.uid
		AuthSession.idToken { token in
			guard !page.left else { return }
			guard let token else {
				// No token: its refresh found the account gone, or failed for a reason of its own (`noTokenFailure`).
				let failure: FirebaseAuthRest.Failure = LiveAuth.noTokenFailure()
				LiveAuth.learnGone(nil, owner: owner, page: page) { gone in
					if gone { done(.gone) } else { done(.failed(failure)) }
				}
				return
			}
			FirebaseAuthRest.lookup(idToken: token) { result in
				guard !page.left else { return }
				if case .failure(let failure) = result {
					LiveAuth.learnGone(failure, owner: owner, page: page) { gone in
						if gone { done(.gone) } else { done(.failed(failure)) }
					}
					return
				}
				guard case .success(let account) = result else {
					done(.failed(.other("lookup")))
					return
				}
				// I7 = A5: the lookup was `owner`'s. A session that is another's by now - or nobody's - is not marked,
				// adopted or signed in by it.
				guard LiveAuth.stillTheCallsSession(uidAtStart: owner, uidNow: AuthSession.uid) else {
					done(.failed(.sessionOver))
					return
				}
				guard account.emailVerified else {
					done(.notYet)
					return
				}
				AuthSession.markVerified()
				// Finish brief 4, I3: verified, so no longer the account with no link yet.
				AuthSession.noLinkUid = LiveAuth.noLinkAfterSentOrVerified(noteUid: AuthSession.noLinkUid, uid: owner)
				// A sign-in waits here, not a sign-up: the account is a returning one (android AuthSession.pendingReturning).
				let returning: Bool = LiveAuth.pendingUid != nil && !LiveAuth.pendingCreated
				LiveAuth.adopt(account, returning: returning)
				AuthSession.idToken(forceRefresh: true) { _ in
					// I4 and I7 again, after the refresh's wait: a page left meanwhile signs nobody in, and only `owner`,
					// still the phone's session, is signed in.
					guard !page.left else { return }
					guard LiveAuth.stillTheCallsSession(uidAtStart: owner, uidNow: AuthSession.uid) else {
						done(.failed(.sessionOver))
						return
					}
					if let uid = LiveAuth.pendingUid, !LiveAuth.pendingCreated {
						LiveAuth.forget()
						Session.shared.signInLive(uid: uid, created: false)
					} else {
						AuthSession.markPendingVerified()
					}
					done(.verified)
				}
			}
		}
	}

	/// What "Resend link" did.
	enum ResendOutcome {
		/// The link went out (a 2xx): only now may the page say "New link sent" (finish brief 2, A6/I10).
		case sent
		/// The account no longer exists: its pending sign-up and its session are forgotten by now.
		case gone
		/// Nothing was sent: the page says so (`verificationLine`) and the link can be tapped again.
		case failed(FirebaseAuthRest.Failure)
	}

	/// Resend link on the verification page. The page used to say "New link sent" whatever became of the send - also
	/// for an account the backend's cleanup had deleted, to which nothing can be sent (finish brief 2, A6/I10).
	/// Finish brief 3. `page` is the verification page's own word that it is still on screen (`PageWatch`; I4): an
	/// answer that lands after the page was left does nothing - no session is forgotten, the page is not told. A
	/// Resend with no token fails with the token refresh's own reason (I5 = A8), where it used to be the no-answer
	/// line whatever the refresh had said.
	static func resendVerification(page: PageWatch, _ done: @escaping (ResendOutcome) -> Void) {
		let owner: String? = AuthSession.uid
		AuthSession.idToken { token in
			guard !page.left else { return }
			guard let token else {
				// No token: its refresh found the account gone, or failed for a reason of its own (`noTokenFailure`).
				let failure: FirebaseAuthRest.Failure = LiveAuth.noTokenFailure()
				LiveAuth.learnGone(nil, owner: owner, page: page) { gone in
					if gone { done(.gone) } else { done(.failed(failure)) }
				}
				return
			}
			FirebaseAuthRest.sendVerification(idToken: token) { failure in
				guard !page.left else { return }
				guard let failure else {
					// Finish brief 4, I3: a link went out for `owner` - the page's subtitle says "We sent" from now on.
					AuthSession.noLinkUid = LiveAuth.noLinkAfterSentOrVerified(noteUid: AuthSession.noLinkUid, uid: owner)
					done(.sent)
					return
				}
				LiveAuth.learnGone(failure, owner: owner, page: page) { gone in
					if gone { done(.gone) } else { done(.failed(failure)) }
				}
			}
		}
	}

	/// A6: how a failed call on the verification page bears on whether its account still exists. Mirrors android
	/// LiveAuthRules.Gone.
	enum Gone {
		/// USER_NOT_FOUND: the account is gone.
		case yes
		/// The token was refused: one forced refresh says whether its account is gone.
		case askRefresh
		/// The network, a busy service, anything else: nothing is learned about the account.
		case no
	}

	/// A6: a pending sign-up older than 24 hours is deleted by the backend's cleanup; "Verify email", the automatic
	/// re-check and "Resend link" each learn of it from the failure of their own call.
	static func gone(_ failure: FirebaseAuthRest.Failure) -> Gone {
		switch failure {
		case .accountGone: return .yes
		case .sessionOver: return .askRefresh
		default: return .no
		}
	}

	/// Brief 3, A5 (I7): "Verify email", the automatic re-check and "Resend link" each wait on the network more than
	/// once, and each used to act, after the wait, on whatever session the phone held by then. `uidAtStart` is the
	/// session the call started with: only while the phone still holds it may the call mark it verified, sign it in,
	/// forget it as gone, or put it to a token refresh. A session that is another's by then - a late sign-up's, or a
	/// sign-in's - is left exactly as it is, and the page hears a failure (`verificationLine`'s "Something went wrong.
	/// Try again."). A call that started with no session has none to act on. Mirrors android
	/// LiveAuthRules.stillTheCallsSession.
	static func stillTheCallsSession(uidAtStart: String?, uidNow: String?) -> Bool {
		uidAtStart != nil && uidAtStart == uidNow
	}

	/// Brief 3, A7 (2) and A8 (I5; it replaces A6's `resendLine`): the verification page's inline line for a call that
	/// failed - "Verify email", the automatic re-check, "Resend link" and the first send alike. One mapping, no new
	/// words: no answer at all is the page's connection line, "Couldn’t reach STAK. Check your connection."; Firebase
	/// saying the attempts came too fast is its own auth line, "Too many attempts. Try again later."; anything else -
	/// another refusal, an answer that cannot be read, a refresh token that stopped working, a page with no session -
	/// is the auth pages' "Something went wrong. Try again.". The page used to say the connection line for every
	/// failure that was not a deleted account, also when Firebase did answer - an untrue statement. A "Resend link"
	/// that never got a token follows the same mapping from the token refresh's own failure (A8; `noTokenFailure`). An
	/// account that no longer exists never reaches this: the page goes back instead (A6). Mirrors android
	/// LiveAuthRules.verificationLine.
	static func verificationLine(_ failure: FirebaseAuthRest.Failure) -> String {
		switch failure {
		case .network: return FirebaseAuthRest.Failure.network.message
		case .tooManyAttempts: return FirebaseAuthRest.Failure.tooManyAttempts.message
		default: return FirebaseAuthRest.Failure.other("").message
		}
	}

	/// Brief 3, A7 (1) (I5): did the verification email that Create account or Sign in sent by itself fail for THIS
	/// session? LiveAuth notes such a failure with the uid it was for (`noteFirstSend`); the page that opens for that
	/// session takes it once. A note left by another session - a sign-up whose page never opened - says nothing about
	/// this one. Mirrors android LiveAuthRules.firstSendFailure.
	static func firstSendFailure(noteUid: String?, noteFailure: FirebaseAuthRest.Failure?, sessionUid: String?) -> FirebaseAuthRest.Failure? {
		guard noteUid != nil, noteUid == sessionUid else { return nil }
		return noteFailure
	}

	/// How the verification page opens: its inline line (nil = none) and the seconds before "Resend link" can be
	/// tapped. Mirrors android LiveAuthRules.Opening.
	struct Opening {
		let notice: String?
		let resendWait: Int
	}

	/// The header says "We sent a verification link to {email}" - the owner's words, kept (A7 (1)). When that first
	/// send failed it is not true, so the page arrives with what a failed "Resend link" leaves behind: the inline line
	/// in its slot, in `verificationLine`'s words, and the link ready to tap instead of counting down. When the send
	/// went out the page opens as it always did: no line, the full countdown. Mirrors android LiveAuthRules.opening.
	/// Finish brief 4, A3/I3 (owner, 2026-11-21): the arrival line stays one-shot, but the link is ready at 0 s on
	/// EVERY opening while no link has gone out for the account (`noLinkYet`) - a page opened again (the A5 pick-up, the
	/// page rebuilt after Back from Set a new password) no longer counts 30 s down to a link nothing was sent before.
	static func opening(firstSendFailure: FirebaseAuthRest.Failure?, noLinkYet: Bool, resendSeconds: Int) -> Opening {
		let wait: Int = (firstSendFailure != nil || noLinkYet) ? 0 : resendSeconds
		guard let firstSendFailure else { return Opening(notice: nil, resendWait: wait) }
		return Opening(notice: LiveAuth.verificationLine(firstSendFailure), resendWait: wait)
	}

	/// Finish brief 4, A3/I3 (owner's answer 10, 2026-11-21: "pick something good that other companies do"; the
	/// lead's reading: the subtitle says what happened, the error line says why, Resend link fixes it). Is "no link
	/// yet" this session's? It is kept per uid (AuthSession.noLinkUid) from a first send that failed until a send goes
	/// out, the address is found verified or the session ends; a note for another account says nothing about this one.
	/// Mirrors android LiveAuthRules.noLinkYet.
	static func noLinkYet(noteUid: String?, sessionUid: String?) -> Bool {
		noteUid != nil && noteUid == sessionUid
	}

	/// The account with no link yet after the first send for `uid` - the one Create account or Sign in makes by
	/// itself; `failure` nil = it went out (A3/I3). A failed one marks `uid`; one that went out leaves no account
	/// marked, as a first send that goes out drops the older arrival note too (`noteFirstSend`). Mirrors android
	/// LiveAuthRules.noLinkAfterFirstSend.
	static func noLinkAfterFirstSend(uid: String, failure: FirebaseAuthRest.Failure?) -> String? {
		guard failure != nil else { return nil }
		return uid
	}

	/// The account with no link yet once a link went out for `uid` - a "Resend link" Firebase took - or its address was
	/// found verified (A3/I3): `uid` is no longer it. A note for another account stays as it is, and so does this
	/// account's after a Resend that failed: that call never comes here. Mirrors android
	/// LiveAuthRules.noLinkAfterSentOrVerified.
	static func noLinkAfterSentOrVerified(noteUid: String?, uid: String?) -> String? {
		if noteUid != nil, noteUid == uid { return nil }
		return noteUid
	}

	/// The verification page's subtitle (A3/I3): while no link has gone out for the account it says so and what to tap;
	/// otherwise the owner's line, unchanged. Supersedes ruling R1's one-shot limit for the subtitle only. Mirrors
	/// android LiveAuthRules.verificationSubtitle.
	static func verificationSubtitle(email: String, noLinkYet: Bool) -> String {
		// Kotlin's trim(), as `sameAddress` and `resetAddress` write it (the page's old line trimmed spaces only).
		let address: String = email.trimmingCharacters(in: .whitespacesAndNewlines)
		if noLinkYet { return "We couldn’t send a verification link to \(address) yet. Tap Resend link to try again." }
		return "We sent a verification link to \(address). Open it to verify your address."
	}

	/// The line "Verify email" (and the automatic re-check) leaves when the address is not verified yet (A3/I3): with
	/// no link out, the step that comes first; otherwise the line as it was. Mirrors android
	/// LiveAuthRules.notVerifiedLine.
	static func notVerifiedLine(noLinkYet: Bool) -> String {
		if noLinkYet { return "Not verified yet. Tap Resend link, then open the link in your email." }
		return "Not verified yet. Open the link in your email."
	}

	/// A7: the address Edit profile's Reset password is for - a live account's sign-in address, the one Firebase's
	/// reset goes to and the one Check your email then names. Never the profile's EMAIL field for it: the user can
	/// retype that on the phone alone, and the page would say a link was sent where none arrives, or send one to a
	/// stranger's account. The persona and a local account send nothing and keep showing the field's address.
	/// Mirrors android LiveAuthRules.resetAddress.
	static func resetAddress(live: Bool, sessionEmail: String, profileEmail: String) -> String {
		live ? sessionEmail.trimmingCharacters(in: .whitespacesAndNewlines) : profileEmail
	}

	/// A10: Delete account - does the note of the last live account on this phone (Session's stak.live.uid) go with
	/// it? Yes for every account but the persona: the "new." state the note speaks for is the deleted account's own and
	/// is wiped with it, so the note would name an account that no longer exists (a local account has none to drop).
	/// The persona's delete wipes only its own bucket: a live account logged out earlier keeps its state for the day it
	/// signs back in, and the note of whose state that is stays with it. Mirrors android
	/// LiveAuthRules.deleteForgetsLiveUid.
	static func deleteForgetsLiveUid(demoAccount: Bool) -> Bool {
		!demoAccount
	}

	/// A6 (finish brief 2): did a verification-page call learn that `owner`'s account no longer exists? `failure` is
	/// the call's own answer, or nil when there was no token to call with. USER_NOT_FOUND says so outright; a refused
	/// token is put to one forced refresh, and securetoken's own USER_NOT_FOUND says so too (`gone`); with no token
	/// at all, the refresh that just failed may have said so (AuthSession.accountMissing). A gone account's pending
	/// sign-up and session are forgotten before `done(true)`. No answer, a busy service or anything else says nothing
	/// about the account: `done(false)`, the caller's own failure. Mirrors android LiveAuth.accountGone.
	/// `page` (finish brief 3, I4): the caller has just asked its page; the one wait in here, the forced refresh, asks
	/// it again - a page left meanwhile forgets nothing and is not told.
	private static func learnGone(_ failure: FirebaseAuthRest.Failure?, owner: String?, page: PageWatch, _ done: @escaping (Bool) -> Void) {
		let settle: (Bool) -> Void = { gone in
			if gone { LiveAuth.forgetGone(owner) }
			done(gone)
		}
		guard let failure else {
			settle(LiveAuth.refreshFoundGone(owner))
			return
		}
		switch LiveAuth.gone(failure) {
		case .yes:
			settle(true)
		case .askRefresh:
			// I7 = A5: the refresh is asked only of `owner`, the session the call started with. When the phone holds
			// another by now, that one is not refreshed on this call's behalf and nothing is learned from it.
			guard LiveAuth.stillTheCallsSession(uidAtStart: owner, uidNow: AuthSession.uid) else {
				settle(false)
				return
			}
			AuthSession.idToken(forceRefresh: true) { _ in
				guard !page.left else { return }
				settle(LiveAuth.refreshFoundGone(owner))
			}
		case .no:
			settle(false)
		}
	}

	/// The session is still `owner`'s and its token refresh found the account gone.
	private static func refreshFoundGone(_ owner: String?) -> Bool {
		owner != nil && AuthSession.uid == owner && AuthSession.accountMissing
	}

	/// The account a verification page waited on no longer exists (A6): its pending sign-up and its session are
	/// forgotten, so Create account, where the page goes back to, makes the account again as a first try does. Only
	/// while the phone still holds that account's session: one taken since is not this call's to drop
	/// (`stillTheCallsSession`; AuthSession.clear takes the pending marker and the tokens with it). Mirrors android
	/// LiveAuth.forgetGone.
	private static func forgetGone(_ owner: String?) {
		if LiveAuth.stillTheCallsSession(uidAtStart: owner, uidNow: AuthSession.uid) { AuthSession.clear() }
	}

	/// A8 of finish brief 3 (I5): a verification-page call got no token - why. The token refresh's own failure when
	/// one just failed (AuthSession.refreshFailure: no answer, too many attempts, a dead refresh token). With no
	/// session on the phone, or with a refresh that was not this session's to hear of, there is nothing to report but
	/// a session that is over - android AuthSession.token()'s NO_SESSION. `verificationLine` turns either into the
	/// page's line.
	private static func noTokenFailure() -> FirebaseAuthRest.Failure {
		AuthSession.refreshFailure ?? .sessionOver
	}

	/// The verification email that Create account or Sign in sends by itself did not go out (finish brief 3, A7 (1);
	/// I5): the failure, and the uid it was for. Both callers used to ignore the send's result, so the page they open
	/// said "We sent a verification link to {email}" and counted 30 seconds down to a Resend link with nothing on its
	/// way. The header's words are the owner's and stay; the page now takes this note once, as it opens, and arrives
	/// showing what a failed Resend leaves (`opening`). In memory only, and not a route's payload: it is true for one
	/// opening of one page. A send that goes out drops an older note. Main queue only. Mirrors android LiveAuth's
	/// firstSendUid / firstSendFailed.
	private static var firstSendUid: String? = nil
	private static var firstSendFailed: FirebaseAuthRest.Failure? = nil

	/// `failure` is the first send's, nil when Firebase took it.
	private static func noteFirstSend(uid: String, _ failure: FirebaseAuthRest.Failure?) {
		firstSendUid = failure != nil ? uid : nil
		firstSendFailed = failure
		// Finish brief 4, A3/I3 (2026-11-21): and whether this account has any link at all - kept until one goes out,
		// the address is verified or the session is cleared; read by every opening of the page, not taken once.
		AuthSession.noLinkUid = LiveAuth.noLinkAfterFirstSend(uid: uid, failure: failure)
	}

	/// The verification page, each time it is built: is no link known to have gone out for this session's account
	/// (finish brief 4, A3/I3)? Then its subtitle says so, "Resend link" is ready at once, and a "not verified yet"
	/// answer points to it (`verificationSubtitle`, `opening`, `notVerifiedLine`). Only read here. Mirrors android
	/// LiveAuth.noLinkYet.
	static func noLinkYet() -> Bool {
		LiveAuth.noLinkYet(noteUid: AuthSession.noLinkUid, sessionUid: AuthSession.uid)
	}

	/// The verification page asks as it opens: did this session's first send fail (A7 (1))? Only read here - the page
	/// drops the note with `firstSendTaken` once it is on screen, so making the page never changes what the app holds
	/// (its state's first values read this; SwiftUI may build the page's struct more than once).
	static func firstSendFailure() -> FirebaseAuthRest.Failure? {
		LiveAuth.firstSendFailure(noteUid: firstSendUid, noteFailure: firstSendFailed, sessionUid: AuthSession.uid)
	}

	/// The verification page has opened with the note (or found none for its session): it is not shown twice.
	static func firstSendTaken() {
		firstSendUid = nil
		firstSendFailed = nil
	}

	/// Forgot password and Resend link: Firebase's reset email. Only a network failure comes back, so the pages
	/// never say whether an address has an account (design 10.3).
	static func sendPasswordReset(email: String, _ done: @escaping (FirebaseAuthRest.Failure?) -> Void) {
		FirebaseAuthRest.sendPasswordReset(email: email) { failure in
			done(failure == .network ? .network : nil)
		}
	}

	/// Profile setup's Proceed for an email sign-up whose address is verified: the uid it becomes, once.
	static func takeVerifiedSignUp() -> String? {
		guard LiveConfig.available, pendingCreated, pendingVerified, let uid = pendingUid, AuthSession.uid == uid else { return nil }
		forget()
		return uid
	}

	/// No account is pending any more: a social pill (a local account, decision O10), a sign-in, a sign-out.
	static func forget() {
		AuthSession.clearPending()
	}

	/// The website account's own name, email and month joined, so a returning account never shows the persona's.
	/// A returning account the website knows by no name reads "STAK User", the website's own fallback (design 7;
	/// League.unnamed), rather than the persona's "Hamza" (review 2026-11-16: UserProfile.greetingName falls back to
	/// the persona's name, and the website asks an email sign-up for none; mirrors android LiveAuth.adopt). A new
	/// account (`returning` false) keeps its empty name: Profile setup asks for one.
	private static func adopt(_ account: FirebaseAuthRest.Account, returning: Bool) {
		let profile = UserProfile.shared
		if !account.displayName.isEmpty {
			profile.displayName = account.displayName.capitalizedWords
		} else if returning {
			profile.displayName = League.unnamed
		}
		if !account.email.isEmpty { profile.email = account.email }
		if account.createdAtMs > 0 {
			profile.joined = joinedFormatter.string(from: Date(timeIntervalSince1970: account.createdAtMs / 1000))
		}
	}

	/// "November 2026" - the Profile hub's joined month, as StakClock writes it.
	private static let joinedFormatter: DateFormatter = {
		let f = DateFormatter()
		f.locale = Locale(identifier: "en_US_POSIX")
		f.dateFormat = "MMMM yyyy"
		return f
	}()
}
