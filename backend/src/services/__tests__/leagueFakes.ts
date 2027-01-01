// Test kit for the League unit tests (not a test file itself): an in-memory stand-in
// for the parts of the Firestore Admin API the league services use, and for Admin Auth.
// No network and no real Firestore -- mocked through vi.mock("../../firebaseAdmin.js").

type Data = Record<string, unknown>;

function isTimestampLike(v: unknown): v is { toMillis(): number } {
	return !!v && typeof v === "object" && typeof (v as { toMillis?: unknown }).toMillis === "function";
}

function isPlainObject(v: unknown): v is Data {
	return !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Uint8Array) && !(v instanceof Date) && !isTimestampLike(v);
}

function clone<T>(v: T): T {
	if (Array.isArray(v)) return v.map(clone) as T;
	if (isPlainObject(v)) {
		const out: Data = {};
		for (const [k, x] of Object.entries(v)) out[k] = clone(x);
		return out as T;
	}
	return v; // primitives, Buffers, Timestamps, Dates are kept by reference
}

function assertNoUndefined(v: unknown, path: string): void {
	if (v === undefined) throw new Error(`Firestore rejects undefined at ${path}`);
	if (Array.isArray(v)) v.forEach((x, i) => assertNoUndefined(x, `${path}[${i}]`));
	else if (isPlainObject(v)) for (const [k, x] of Object.entries(v)) assertNoUndefined(x, `${path}.${k}`);
}

function deepMerge(target: Data, source: Data): Data {
	const out: Data = { ...target };
	for (const [k, v] of Object.entries(source)) {
		out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k] as Data, v) : clone(v);
	}
	return out;
}

const comparable = (v: unknown): unknown => (isTimestampLike(v) ? v.toMillis() : v);

export class FakeDocSnapshot {
	constructor(readonly ref: FakeDocRef, private readonly value: Data | undefined) {}
	get id(): string {
		return this.ref.id;
	}
	get exists(): boolean {
		return this.value !== undefined;
	}
	data(): Data | undefined {
		return this.value === undefined ? undefined : clone(this.value);
	}
}

export class FakeDocRef {
	constructor(readonly db: FakeFirestore, readonly path: string) {}
	get id(): string {
		return this.path.split("/").pop() ?? "";
	}
	collection(name: string): FakeQuery {
		return new FakeQuery(this.db, `${this.path}/${name}`);
	}
	async get(): Promise<FakeDocSnapshot> {
		return this.db.snapshot(this);
	}
	async set(data: Data, opts?: { merge?: boolean }): Promise<void> {
		this.db.applySet(this.path, data, opts);
	}
	/** Like the Admin SDK: the write fails with ALREADY_EXISTS (gRPC 6) when the document exists. */
	async create(data: Data): Promise<void> {
		this.db.applyCreate(this.path, data);
	}
	async update(data: Data): Promise<void> {
		this.db.applyUpdate(this.path, data);
	}
	async delete(): Promise<void> {
		this.db.docs.delete(this.path);
	}
}

/**
 * A field name, or the Admin SDK's FieldPath.documentId(), which prints as "__name__" (the SDK reads
 * the string "__name__" the same way): the document's id. Ids compare as JavaScript strings, which for
 * ASCII ids is Firestore's order (finish brief 4b, B10: account deletion's "{uid}_" id range).
 */
type FieldRef = string | { toString(): string };

function fieldOf(doc: { path: string; data: Data }, field: FieldRef): unknown {
	return String(field) === "__name__" ? doc.path.slice(doc.path.lastIndexOf("/") + 1) : doc.data[field as string];
}

interface Filter {
	field: FieldRef;
	op: string;
	value: unknown;
}
interface Order {
	field: FieldRef;
	dir: "asc" | "desc";
}

function matches(actual: unknown, op: string, expected: unknown): boolean {
	const a = comparable(actual) as number | string;
	const e = comparable(expected) as number | string;
	switch (op) {
		case "==": return a === e;
		case ">": return a !== undefined && a > e;
		case ">=": return a !== undefined && a >= e;
		case "<": return a !== undefined && a < e;
		case "<=": return a !== undefined && a <= e;
		default: throw new Error(`Fake Firestore: unsupported operator ${op}`);
	}
}

export class FakeQuery {
	constructor(
		readonly db: FakeFirestore,
		readonly collectionPath: string,
		private readonly filters: Filter[] = [],
		private readonly orders: Order[] = [],
		private readonly limitN: number | null = null,
		private readonly after: FakeDocSnapshot | null = null,
	) {}
	doc(id?: string): FakeDocRef {
		return new FakeDocRef(this.db, `${this.collectionPath}/${id ?? `auto${++this.db.autoIds}`}`);
	}
	/** Like CollectionReference.add: a new document with an automatic id (swipes/, events/). */
	async add(data: Data): Promise<FakeDocRef> {
		const ref = this.doc();
		await ref.set(data);
		return ref;
	}
	where(field: FieldRef, op: string, value: unknown): FakeQuery {
		return new FakeQuery(this.db, this.collectionPath, [...this.filters, { field, op, value }], this.orders, this.limitN, this.after);
	}
	orderBy(field: FieldRef, dir: "asc" | "desc" = "asc"): FakeQuery {
		return new FakeQuery(this.db, this.collectionPath, this.filters, [...this.orders, { field, dir }], this.limitN, this.after);
	}
	limit(n: number): FakeQuery {
		return new FakeQuery(this.db, this.collectionPath, this.filters, this.orders, n, this.after);
	}
	startAfter(snap: FakeDocSnapshot): FakeQuery {
		return new FakeQuery(this.db, this.collectionPath, this.filters, this.orders, this.limitN, snap);
	}
	/** A field mask only trims what comes back; the fake returns whole documents. */
	select(..._fields: string[]): FakeQuery {
		return this;
	}
	async get(): Promise<{ docs: FakeDocSnapshot[]; empty: boolean; size: number }> {
		let docs = this.db.docsIn(this.collectionPath).filter((d) => this.filters.every((f) => matches(fieldOf(d, f.field), f.op, f.value)));
		const lastDir = this.orders.length > 0 ? this.orders[this.orders.length - 1].dir : "asc";
		docs.sort((x, y) => {
			for (const o of this.orders) {
				const a = comparable(fieldOf(x, o.field)) as number | string;
				const b = comparable(fieldOf(y, o.field)) as number | string;
				if (a < b) return o.dir === "asc" ? -1 : 1;
				if (a > b) return o.dir === "asc" ? 1 : -1;
			}
			const byId = x.path < y.path ? -1 : x.path > y.path ? 1 : 0;
			return lastDir === "asc" ? byId : -byId;
		});
		if (this.after) {
			const at = docs.findIndex((d) => d.path === this.after?.ref.path);
			if (at < 0) throw new Error("Fake Firestore: startAfter needs a document from the same results");
			docs = docs.slice(at + 1);
		}
		if (this.limitN !== null) docs = docs.slice(0, this.limitN);
		const snaps = docs.map((d) => new FakeDocSnapshot(new FakeDocRef(this.db, d.path), clone(d.data)));
		this.db.queries.push({ collection: this.collectionPath, returned: snaps.length });
		return { docs: snaps, empty: snaps.length === 0, size: snaps.length };
	}
}

type Op = () => void;

export class FakeTransaction {
	readonly ops: Op[] = [];
	constructor(private readonly db: FakeFirestore) {}
	async get(ref: FakeDocRef): Promise<FakeDocSnapshot> {
		if (this.ops.length > 0) throw new Error("Firestore transactions require all reads before writes");
		return this.db.snapshot(ref);
	}
	async getAll(...refs: FakeDocRef[]): Promise<FakeDocSnapshot[]> {
		if (this.ops.length > 0) throw new Error("Firestore transactions require all reads before writes");
		if (refs.length === 0) throw new Error("getAll needs at least one document");
		return refs.map((ref) => this.db.snapshot(ref));
	}
	set(ref: FakeDocRef, data: Data, opts?: { merge?: boolean }): this {
		assertNoUndefined(data, ref.path);
		this.ops.push(() => this.db.applySet(ref.path, data, opts));
		return this;
	}
	update(ref: FakeDocRef, data: Data): this {
		assertNoUndefined(data, ref.path);
		this.ops.push(() => this.db.applyUpdate(ref.path, data));
		return this;
	}
	delete(ref: FakeDocRef): this {
		this.ops.push(() => {
			this.db.docs.delete(ref.path);
		});
		return this;
	}
}

export class FakeBatch {
	private readonly ops: Op[] = [];
	constructor(private readonly db: FakeFirestore) {}
	set(ref: FakeDocRef, data: Data, opts?: { merge?: boolean }): this {
		assertNoUndefined(data, ref.path);
		this.ops.push(() => this.db.applySet(ref.path, data, opts));
		return this;
	}
	update(ref: FakeDocRef, data: Data): this {
		assertNoUndefined(data, ref.path);
		this.ops.push(() => this.db.applyUpdate(ref.path, data));
		return this;
	}
	delete(ref: FakeDocRef): this {
		this.ops.push(() => {
			this.db.docs.delete(ref.path);
		});
		return this;
	}
	async commit(): Promise<void> {
		if (this.ops.length > 500) throw new Error("A batch takes at most 500 writes");
		const before = new Map(this.db.docs);
		try {
			this.ops.forEach((op) => op());
			this.db.batchCommits++;
		} catch (error) {
			this.db.docs = before; // all or nothing
			throw error;
		}
	}
}

export class FakeFirestore {
	docs = new Map<string, Data>();
	autoIds = 0;
	transactions = 0;
	batchCommits = 0;
	/** Every query run: its collection and how many documents came back (each is a read). */
	queries: Array<{ collection: string; returned: number }> = [];

	collection(name: string): FakeQuery {
		return new FakeQuery(this, name);
	}
	snapshot(ref: FakeDocRef): FakeDocSnapshot {
		const value = this.docs.get(ref.path);
		return new FakeDocSnapshot(ref, value === undefined ? undefined : clone(value));
	}
	docsIn(collectionPath: string): Array<{ path: string; data: Data }> {
		const depth = collectionPath.split("/").length + 1;
		return [...this.docs.entries()]
			.filter(([path]) => path.startsWith(`${collectionPath}/`) && path.split("/").length === depth)
			.map(([path, data]) => ({ path, data }));
	}
	applySet(path: string, data: Data, opts?: { merge?: boolean }): void {
		assertNoUndefined(data, path);
		this.docs.set(path, opts?.merge ? deepMerge(this.docs.get(path) ?? {}, data) : clone(data));
	}
	applyUpdate(path: string, data: Data): void {
		const current = this.docs.get(path);
		if (!current) throw Object.assign(new Error(`No document to update: ${path}`), { code: 5 });
		this.docs.set(path, { ...current, ...clone(data) });
	}
	applyCreate(path: string, data: Data): void {
		if (this.docs.has(path)) throw Object.assign(new Error(`6 ALREADY_EXISTS: Document already exists: ${path}`), { code: 6 });
		this.applySet(path, data);
	}
	async runTransaction<T>(fn: (tx: FakeTransaction) => Promise<T>): Promise<T> {
		const tx = new FakeTransaction(this);
		const result = await fn(tx); // a throw discards the buffered writes, like Firestore
		tx.ops.forEach((op) => op());
		this.transactions++;
		return result;
	}
	batch(): FakeBatch {
		return new FakeBatch(this);
	}
	async getAll(...refs: FakeDocRef[]): Promise<FakeDocSnapshot[]> {
		if (refs.length === 0) throw new Error("getAll needs at least one document");
		return refs.map((ref) => this.snapshot(ref));
	}
	async recursiveDelete(ref: FakeDocRef): Promise<void> {
		for (const path of [...this.docs.keys()]) if (path === ref.path || path.startsWith(`${ref.path}/`)) this.docs.delete(path);
	}

	// ── test helpers ──
	put(path: string, data: Data): void {
		this.docs.set(path, clone(data));
	}
	read(path: string): Data | undefined {
		const value = this.docs.get(path);
		return value === undefined ? undefined : clone(value);
	}
	pathsUnder(prefix: string): string[] {
		return [...this.docs.keys()].filter((p) => p.startsWith(prefix)).sort();
	}
}

interface FakeUser {
	uid: string;
	displayName?: string;
	photoURL?: string;
	[key: string]: unknown;
}

export class FakeAuth {
	users = new Map<string, FakeUser>();
	updates: Array<{ uid: string; props: Record<string, unknown> }> = [];

	add(uid: string, props: Omit<FakeUser, "uid"> = {}): this {
		this.users.set(uid, { uid, ...props });
		return this;
	}
	async getUser(uid: string): Promise<FakeUser> {
		const user = this.users.get(uid);
		if (!user) throw Object.assign(new Error("There is no user record corresponding to the provided identifier."), { code: "auth/user-not-found" });
		return { ...user };
	}
	async getUsers(ids: Array<{ uid: string }>): Promise<{ users: FakeUser[]; notFound: Array<{ uid: string }> }> {
		if (ids.length > 100) throw new Error("getUsers takes at most 100 identifiers");
		const users: FakeUser[] = [];
		const notFound: Array<{ uid: string }> = [];
		for (const id of ids) {
			const user = this.users.get(id.uid);
			if (user) users.push({ ...user });
			else notFound.push(id);
		}
		return { users, notFound };
	}
	async updateUser(uid: string, props: Record<string, unknown>): Promise<FakeUser> {
		this.updates.push({ uid, props });
		const user: FakeUser = this.users.get(uid) ?? { uid };
		for (const [k, v] of Object.entries(props)) {
			if (v === null) delete user[k];
			else user[k] = v;
		}
		this.users.set(uid, user);
		return { ...user };
	}
}

/** A stand-in module export that always forwards to the current fake (survives vi.resetModules). */
export function lazyProxy<T extends object>(current: () => T): T {
	return new Proxy({} as T, {
		get(_target, prop) {
			const target = current();
			const value = Reflect.get(target, prop, target) as unknown;
			return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
		},
	});
}

/** A JPEG-shaped buffer: SOI, APP0 (JFIF), APP1 (EXIF with a GPS marker string), COM, SOF0 (w x h), SOS + scan data, EOI. */
export function makeJpeg(width: number, height: number): Buffer {
	const segment = (marker: number, payload: Buffer) => {
		const len = Buffer.alloc(2);
		len.writeUInt16BE(payload.length + 2);
		return Buffer.concat([Buffer.from([0xff, marker]), len, payload]);
	};
	const sof = Buffer.alloc(15);
	sof[0] = 8; // precision
	sof.writeUInt16BE(height, 1);
	sof.writeUInt16BE(width, 3);
	sof[5] = 3; // components
	return Buffer.concat([
		Buffer.from([0xff, 0xd8]),
		segment(0xe0, Buffer.from("JFIF\0\x01\x02\0\0\x01\0\x01\0\0", "latin1")),
		segment(0xe1, Buffer.from("Exif\0\0GPS-LATITUDE-51.5072", "latin1")),
		segment(0xfe, Buffer.from("taken at home", "latin1")),
		segment(0xc0, sof),
		segment(0xda, Buffer.from([0x03, 0x01, 0x00, 0x02, 0x11, 0x03, 0x11, 0x00, 0x3f, 0x00])),
		Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]), // entropy-coded data (FF00 is a stuffed byte)
		Buffer.from([0xff, 0xd9]),
	]);
}

/** A PNG-shaped buffer: signature, IHDR (w x h), tEXt (a location), IDAT, IEND. CRCs are not checked by the walker. */
export function makePng(width: number, height: number): Buffer {
	const chunk = (type: string, payload: Buffer) => {
		const len = Buffer.alloc(4);
		len.writeUInt32BE(payload.length);
		return Buffer.concat([len, Buffer.from(type, "latin1"), payload, Buffer.alloc(4)]);
	};
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 6;
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", ihdr),
		chunk("tEXt", Buffer.from("Location\0Lagos", "latin1")),
		chunk("IDAT", Buffer.from([1, 2, 3, 4])),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** One JPEG marker segment: FF, the marker, a two-byte length that counts itself, the payload. */
export function jpegSegment(marker: number, payload: Buffer | string): Buffer {
	const body = typeof payload === "string" ? Buffer.from(payload, "latin1") : payload;
	const len = Buffer.alloc(2);
	len.writeUInt16BE(body.length + 2);
	return Buffer.concat([Buffer.from([0xff, marker]), len, body]);
}

/**
 * A progressive-JPEG-shaped upload and what a metadata strip must leave of it.
 * `bytes`: SOI, APP0 (JFIF), APP1 (EXIF), DQT, SOF2 (w x h), DHT, then three scans, each with its
 * SOS header, and EOI. Between the scans, beside the next scan's own tables (DHT, DRI): an APP1
 * (XMP), a COM, an APP13 (IPTC) and an APP0 (JFXX), the last two behind fill bytes. After the end
 * of the image: `trailer` (by default a second JPEG with its own EXIF, as a phone stores a depth
 * map or a motion photo).
 * `clean`: the same file without the EXIF, without the four segments between the scans and without
 * the trailer; every scan, table and header is still there, byte for byte.
 */
export function makeProgressiveJpeg(width: number, height: number, trailer: Buffer = makeJpeg(8, 8)): { bytes: Buffer; clean: Buffer } {
	const sof = Buffer.alloc(15);
	sof[0] = 8; // precision
	sof.writeUInt16BE(height, 1);
	sof.writeUInt16BE(width, 3);
	sof[5] = 3; // components
	const fill = Buffer.from([0xff, 0xff]);
	const parts: Array<{ keep: boolean; bytes: Buffer }> = [
		{ keep: true, bytes: Buffer.from([0xff, 0xd8]) },
		{ keep: true, bytes: jpegSegment(0xe0, "JFIF\0\x01\x02\0\0\x01\0\x01\0\0") },
		{ keep: false, bytes: jpegSegment(0xe1, "Exif\0\0GPS-LATITUDE-51.5072") },
		{ keep: true, bytes: jpegSegment(0xdb, Buffer.alloc(65, 0x10)) },
		{ keep: true, bytes: jpegSegment(0xc2, sof) },
		{ keep: true, bytes: jpegSegment(0xc4, Buffer.from([0x00, 0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01])) },
		{ keep: true, bytes: jpegSegment(0xda, Buffer.from([0x03, 0x01, 0x00, 0x02, 0x10, 0x03, 0x10, 0x00, 0x00, 0x01])) },
		{ keep: true, bytes: Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0x9a]) }, // scan 1: a stuffed FF 00 and a restart marker
		{ keep: false, bytes: jpegSegment(0xe1, "http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPS-BETWEEN-SCANS</x:xmpmeta>") },
		{ keep: false, bytes: jpegSegment(0xfe, "comment between scans") },
		// The next scan's own table stays whatever its bytes look like: this one holds FF E1, FF FE and FF D9.
		{ keep: true, bytes: jpegSegment(0xc4, Buffer.from([0x10, 0xff, 0xe1, 0x00, 0x04, 0xff, 0xfe, 0xff, 0xd9, 0x05])) },
		{ keep: true, bytes: jpegSegment(0xdd, Buffer.from([0x00, 0x04])) },
		{ keep: true, bytes: jpegSegment(0xda, Buffer.from([0x01, 0x01, 0x10, 0x01, 0x05, 0x02])) },
		{ keep: true, bytes: Buffer.from([0xab, 0xff, 0x00, 0xcd, 0xff, 0xd1, 0xef]) }, // scan 2
		{ keep: false, bytes: Buffer.concat([fill, jpegSegment(0xed, "Photoshop 3.0\x008BIM IPTC-BETWEEN-SCANS")]) },
		{ keep: false, bytes: Buffer.concat([fill, jpegSegment(0xe0, "JFXX\0\x13THUMBNAIL-BETWEEN-SCANS")]) },
		{ keep: true, bytes: jpegSegment(0xc4, Buffer.from([0x11, 0x00, 0x02, 0x01, 0x03])) },
		{ keep: true, bytes: jpegSegment(0xda, Buffer.from([0x01, 0x02, 0x11, 0x01, 0x3f, 0x00])) },
		{ keep: true, bytes: Buffer.from([0x21, 0x43, 0x65]) }, // scan 3
		{ keep: true, bytes: Buffer.from([0xff, 0xd9]) },
		{ keep: false, bytes: trailer },
	];
	return {
		bytes: Buffer.concat(parts.map((p) => p.bytes)),
		clean: Buffer.concat(parts.filter((p) => p.keep).map((p) => p.bytes)),
	};
}

/**
 * A real progressive JPEG, base64: a 16 x 16 picture encoded by libjpeg-turbo 3.1.3 (Pillow
 * 12.1.1, quality 50, progressive), 10 scans with a Huffman table before most of them.
 * `upload`: the encoder's file with EXIF (GPS) and a comment in its head, an APP1 and a COM
 * spliced in after each of the first nine scans, and bytes (with one more APP1) after the
 * end-of-image marker. Planted strings: EXIF-MAKE-IN-HEAD, COMMENT-IN-HEAD, GPS-BETWEEN-SCANS-n,
 * COMMENT-BETWEEN-SCANS-n, AFTER-THE-END-OF-IMAGE, GPS-AFTER-THE-END.
 * `clean`: the encoder's own file less its APP1 and COM segments, which decodes to the same
 * pixels as `upload` (checked with the decoder when this was made).
 */
export const REAL_PROGRESSIVE_JPEG = {
	width: 16,
	height: 16,
	scans: 10,
	upload: [
		"/9j/4AAQSkZJRgABAQAAAQABAAD/4QB2RXhpZgAATU0AKgAAAAgAAgEPAAIAAAASAAAAJoglAAQAAAABAAAAOAAAAABFWElGLU1BS0UtSU4t",
		"SEVBRAAAAgABAAIAAAACTgAAAAACAAUAAAADAAAAVgAAAAAAAAAzAAAAAQAAAB4AAAABAAAAGgAAAAH//gARQ09NTUVOVC1JTi1IRUFE/9sA",
		"QwAQCwwODAoQDg0OEhEQExgoGhgWFhgxIyUdKDozPTw5Mzg3QEhcTkBEV0U3OFBtUVdfYmdoZz5NcXlwZHhcZWdj/9sAQwEREhIYFRgvGhov",
		"Y0I4QmNjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2Nj/8IAEQgAEAAQAwEiAAIRAQMRAf/EABUAAQEA",
		"AAAAAAAAAAAAAAAAAAME/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEAMQAAABirZj/+EAG0V4aWYAAEdQUy1CRVRXRUVOLVNDQU5T",
		"LTD//gAZQ09NTUVOVC1CRVRXRUVOLVNDQU5TLTD/xAAXEAADAQAAAAAAAAAAAAAAAAAAAQIS/9oACAEBAAEFApgUE4Mpr//hABtFeGlmAABH",
		"UFMtQkVUV0VFTi1TQ0FOUy0x//4AGUNPTU1FTlQtQkVUV0VFTi1TQ0FOUy0x/8QAFxEAAwEAAAAAAAAAAAAAAAAAAAEDEf/aAAgBAwEBPwGN",
		"Xh//4QAbRXhpZgAAR1BTLUJFVFdFRU4tU0NBTlMtMv/+ABlDT01NRU5ULUJFVFdFRU4tU0NBTlMtMv/EABcRAAMBAAAAAAAAAAAAAAAAAAAB",
		"AwL/2gAIAQIBAT8B1RyP/+EAG0V4aWYAAEdQUy1CRVRXRUVOLVNDQU5TLTP//gAZQ09NTUVOVC1CRVRXRUVOLVNDQU5TLTP/xAAXEAEBAQEA",
		"AAAAAAAAAAAAAAABABAx/9oACAEBAAY/As6SX//hABtFeGlmAABHUFMtQkVUV0VFTi1TQ0FOUy00//4AGUNPTU1FTlQtQkVUV0VFTi1TQ0FO",
		"Uy00/8QAGhAAAgMBAQAAAAAAAAAAAAAAAAERITFBUf/aAAgBAQABPyGAlWSoHssrs6I/D//hABtFeGlmAABHUFMtQkVUV0VFTi1TQ0FOUy01",
		"//4AGUNPTU1FTlQtQkVUV0VFTi1TQ0FOUy01/9oADAMBAAIAAwAAABBT/+EAG0V4aWYAAEdQUy1CRVRXRUVOLVNDQU5TLTb//gAZQ09NTUVO",
		"VC1CRVRXRUVOLVNDQU5TLTb/xAAWEQEBAQAAAAAAAAAAAAAAAAABABH/2gAIAQMBAT8Q1VL/4QAbRXhpZgAAR1BTLUJFVFdFRU4tU0NBTlMt",
		"N//+ABlDT01NRU5ULUJFVFdFRU4tU0NBTlMtN//EABkRAAEFAAAAAAAAAAAAAAAAABEAAUGx0f/aAAgBAgEBPxBwMVpX/+EAG0V4aWYAAEdQ",
		"Uy1CRVRXRUVOLVNDQU5TLTj//gAZQ09NTUVOVC1CRVRXRUVOLVNDQU5TLTj/xAAeEAEAAgIBBQAAAAAAAAAAAAABESEAQVExYXGRwf/aAAgB",
		"AQABPxDTDjxhpZFQQvbFxVJSghob0/TkxEOCqMlwTuCfT0c//9lBRlRFUi1USEUtRU5ELU9GLUlNQUdF/+EAGUV4aWYAAEdQUy1BRlRFUi1U",
		"SEUtRU5E",
	].join(""),
	clean: [
		"/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1x",
		"eXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wgAR",
		"CAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAwT/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGKtmP/xAAX",
		"EAADAQAAAAAAAAAAAAAAAAAAAQIS/9oACAEBAAEFApgUE4Mpr//EABcRAAMBAAAAAAAAAAAAAAAAAAABAxH/2gAIAQMBAT8BjV4f/8QAFxEA",
		"AwEAAAAAAAAAAAAAAAAAAAEDAv/aAAgBAgEBPwHVHI//xAAXEAEBAQEAAAAAAAAAAAAAAAABABAx/9oACAEBAAY/As6SX//EABoQAAIDAQEA",
		"AAAAAAAAAAAAAAABESExQVH/2gAIAQEAAT8hgJVkqB7LK7OiPw//2gAMAwEAAgADAAAAEFP/xAAWEQEBAQAAAAAAAAAAAAAAAAABABH/2gAI",
		"AQMBAT8Q1VL/xAAZEQABBQAAAAAAAAAAAAAAAAARAAFBsdH/2gAIAQIBAT8QcDFaV//EAB4QAQACAgEFAAAAAAAAAAAAAAERIQBBUTFhcZHB",
		"/9oACAEBAAE/ENMOPGGlkVBC9sXFUlKCGhvT9OTEQ4KoyXBO4J9PRz//2Q==",
	].join(""),
};

/**
 * A JFIF APP0 segment as the kit writes it (version 1.02, no units, 1 : 1): the 14-byte header
 * saying a thumbnail of `width` x `height`, then `after` (a thumbnail's RGB bytes, 3 a pixel).
 * With no arguments it is the header makeJpeg writes: no thumbnail.
 */
export function jfifSegment(width = 0, height = 0, after: Buffer | string = ""): Buffer {
	const tail = typeof after === "string" ? Buffer.from(after, "latin1") : after;
	return jpegSegment(0xe0, Buffer.concat([Buffer.from("JFIF\0\x01\x02\0\0\x01\0\x01", "latin1"), Buffer.from([width, height]), tail]));
}

/** A JPEG-shaped buffer with a frame header and no scan: SOI, APP0 (JFIF), SOF0 (w x h), EOI. It has a size and no picture. */
export function makeScanlessJpeg(width: number, height: number): Buffer {
	const sof = Buffer.alloc(15);
	sof[0] = 8; // precision
	sof.writeUInt16BE(height, 1);
	sof.writeUInt16BE(width, 3);
	sof[5] = 3; // components
	return Buffer.concat([Buffer.from([0xff, 0xd8]), jfifSegment(), jpegSegment(0xc0, sof), Buffer.from([0xff, 0xd9])]);
}

/**
 * A real JPEG that carries both APP0 thumbnails, base64. A 64 x 48 picture was cropped to its
 * 32 x 24 centre and the crop encoded by libjpeg-turbo 3.1.3 (Pillow 12.1.1, quality 50,
 * optimised tables).
 * `upload`: the encoder's file with its JFIF header written the way software that keeps a
 * thumbnail writes it: version 1.02 and a 16 x 12 RGB thumbnail (576 bytes) of the picture
 * BEFORE the crop inside the JFIF APP0, then a JFXX APP0 (extension 0x10) holding the same
 * thumbnail as a JPEG stream of the same encoder (319 bytes).
 * `clean`: the encoder's own file, its JFIF header saying 1.02 and no thumbnail. It decodes to
 * the same pixels as `upload`; a JFIF reader finds two thumbnails in `upload`, both showing a
 * part of the picture that the crop removed, and none in `clean` (checked with the decoder
 * when this was made).
 */
export const REAL_THUMBNAIL_JPEG = {
	width: 32,
	height: 24,
	/** The thumbnails' size, as the JFIF header of `upload` states it. */
	thumbnail: { width: 16, height: 12 },
	upload: [
		"/9j/4AJQSkZJRgABAgAAAQABEAz/AAD/AAD/AAD/AABPEzBfETpzFUJ+EkiOFFKjFV61FGLBFmvRFnLmEXnzEX1hFYv/AAD/AAD/AAD/AABQ",
		"KzdiKkJwJUyEKVWTJlqiK16vJmu/KHPQJ3zfJoLyJYpkJpP/AAD/AAD/AAD/AABSPEJhPEdxPVJ/O1ePOWKhPWmwOnDFPH3VPYXjPYvjOpGA",
		"PpoRTyolTzIxTzdCTkFOTklgTVRxUVqAT2ORT2qiT3OzTXzBT4DVTYnnTo/kUZkmTqMRZDIlYjkzY0VBZEpRYlJhYlpzY2B/Y2yPZnKjZXqy",
		"Xn7EZIfRYZDkZZzzYaByYakSdjoieUQxeE1BeFJQdV1jeGNvd2uCenSTeXqgeICxeInCdJPSdJnkdaLge6pidrEQjUEki0o0jVI/jFpPjmBh",
		"iGlyjHCCjXyTioOhjIq0i5TBiZrSj6Thh6jei7RVjLkTnE0ioFE0nl1DoGRToWthoHFwn3yDoICUnIyhnZKwoJrCn6bSnazioa/yorxVosAT",
		"tFEetFswtGJBs2pUsnRhs3xzsICDsYuStJChtZiwsqHAtarOs67itbrwscGCssoTxFsgyV8xxWdFyXBUx3lgxoRyxouBx5WVxpiiyKGyx6rD",
		"yrHRxbnhyMDyys2Ax9ER22Ei2mcy23BA3HxU2IJj2Ylz3ZOD3Z2S3KKi2K+x3LDD3rzS28Lh3Mvy29Rf29sR720h728y4nhD8YBR4Ixg3pVv",
		"7puB4aKR76mh8LGy7r3B8MPQ7szjz9Xw7ttE4eT/4AFHSkZYWAAQ/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdA",
		"SFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2Nj",
		"Y2NjY2NjY2NjY2NjY2NjY2P/wAARCAAMABADASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAABf/EAB4QAAICAgIDAAAAAAAAAAAAAAEC",
		"AAMEIgVCIzGx/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgP/xAAaEQACAwEBAAAAAAAAAAAAAAABEQACAwQF/9oADAMBAAIRAxEAPwAyrBe0guPU",
		"QTjPA+vUxbHorBGsUFKLQxC9T8k8rpAQc/paaO1iyZ//2f/bAEMAEAsMDgwKEA4NDhIREBMYKBoYFhYYMSMlHSg6Mz08OTM4N0BIXE5ARFdF",
		"NzhQbVFXX2JnaGc+TXF5cGR4XGVnY//bAEMBERISGBUYLxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2Nj",
		"Y2NjY2NjY2NjY//AABEIABgAIAMBIgACEQEDEQH/xAAWAAEBAQAAAAAAAAAAAAAAAAADAAX/xAAeEAACAQQDAQAAAAAAAAAAAAAAAgMBESEx",
		"QVFh8f/EABgBAAIDAAAAAAAAAAAAAAAAAAIEAQMF/8QAFxEBAQEBAAAAAAAAAAAAAAAAAQADAv/aAAwDAQACEQMRAD8AylixodYuB1ipTgZI",
		"s6BGjPWBYvoqRX3QdYvLjLFXq1Ahn89Y1izrWRVi8IiksPPpmWKmL7GSLwiCGd46b//Z",
	].join(""),
	clean: [
		"/9j/4AAQSkZJRgABAgAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1x",
		"eXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAAR",
		"CAAYACADASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAwAF/8QAHhAAAgEEAwEAAAAAAAAAAAAAAAIDAREhMUFRYfH/xAAYAQACAwAA",
		"AAAAAAAAAAAAAAACBAEDBf/EABcRAQEBAQAAAAAAAAAAAAAAAAEAAwL/2gAMAwEAAhEDEQA/AMpYsaHWLgdYqU4GSLOgRoz1gWL6KkV90HWL",
		"y4yxV6tQIZ/PWNYs61kVYvCIpLDz6Zlipi+xki8IghneOm//2Q==",
	].join(""),
};

/**
 * A real JPEG with a colour profile, base64 (finish brief 3b, ruling R3: B8). A 32 x 24 picture in
 * saturated reds, greens and blues, encoded by libjpeg-turbo 3.1.3 (Pillow 12.1.1, quality 50,
 * optimised tables) with `profile`: the 536-byte Display P3 ICC profile (Apple, v4) that iPhones and
 * Macs embed in a wide-colour picture, read out of an image in this repository.
 * `clean`: the encoder's own file: SOI, the JFIF header, the profile in one APP2 segment
 * ("ICC_PROFILE\0", part 1 of 1), the tables, the scan, EOI.
 * `upload`: the same picture saved by the same encoder as a multi-picture file, the way a phone
 * stores a photo: EXIF (make, model, GPS) and XMP in APP1, an MPF index in APP2 beside the profile,
 * a comment, and a second picture (a 16 x 12 depth map with its own copy of that metadata) after
 * the first one's end-of-image marker. Planted strings: PHONE-MAKE-IN-EXIF, PHONE-MODEL-IN-EXIF,
 * XMP-GPS-51.5072, COMMENT-IN-HEAD.
 * Both decode to the same pixels and carry the same profile, and the upload less its APP1
 * segments, its MPF index, its comment and the depth map is `clean` byte for byte (checked with
 * the decoder when this was made).
 */
export const REAL_ICC_JPEG = {
	width: 32,
	height: 24,
	profile: [
		"AAACGGFwcGwEAAAAbW50clJHQiBYWVogB+YAAQABAAAAAAAAYWNzcEFQUEwAAAAAQVBQTAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1h",
		"cHBsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKZGVzYwAAAPwAAAAwY3BydAAAASwAAABQd3RwdAAA",
		"AXwAAAAUclhZWgAAAZAAAAAUZ1hZWgAAAaQAAAAUYlhZWgAAAbgAAAAUclRSQwAAAcwAAAAgY2hhZAAAAewAAAAsYlRSQwAAAcwAAAAgZ1RS",
		"QwAAAcwAAAAgbWx1YwAAAAAAAAABAAAADGVuVVMAAAAUAAAAHABEAGkAcwBwAGwAYQB5ACAAUAAzbWx1YwAAAAAAAAABAAAADGVuVVMAAAA0",
		"AAAAHABDAG8AcAB5AHIAaQBnAGgAdAAgAEEAcABwAGwAZQAgAEkAbgBjAC4ALAAgADIAMAAyADJYWVogAAAAAAAA9tUAAQAAAADTLFhZWiAA",
		"AAAAAACD3wAAPb////+7WFlaIAAAAAAAAEq/AACxNwAACrlYWVogAAAAAAAAKDgAABELAADIuXBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAA",
		"E9AAAApbc2YzMgAAAAAAAQxCAAAF3v//8yYAAAeTAAD9kP//+6L///2jAAAD3AAAwG4=",
	].join(""),
	upload: [
		"/9j/4AAQSkZJRgABAQAAAQABAAD/4QDIRXhpZgAATU0AKgAAAAgAAwEPAAIAAAATAAAAMgEQAAIAAAAUAAAARoglAAQAAAABAAAAWgAAAABQ",
		"SE9ORS1NQUtFLUlOLUVYSUYAAFBIT05FLU1PREVMLUlOLUVYSUYAAAQAAQACAAAAAk4AAAAAAgAFAAAAAwAAAJAAAwACAAAAAlcAAAAABAAF",
		"AAAAAwAAAKgAAAAAAAAAMwAAAAEAAAAeAAAAAQAAABoAAAABAAAAAAAAAAEAAAAHAAAAAQAAACcAAAAB/+IAaE1QRgBJSSoACAAAAAMAALAH",
		"AAQAAAAwMTAwAbAEAAEAAAACAAAAArAHACAAAAAyAAAAAAAAAAAAAwC5BQAAAAAAAAAAAAAAAAAAeAQAANMEAAAAAAAAICAgICAgICAgICAg",
		"ICAgIP/hAJdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvADx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6bWV0YS8iPjxyZGY6UkRG",
		"PjxyZGY6RGVzY3JpcHRpb24gZXhpZjpHUFNMYXRpdHVkZT0iWE1QLUdQUy01MS41MDcyIi8+PC9yZGY6UkRGPjwveDp4bXBtZXRhPv/iAihJ",
		"Q0NfUFJPRklMRQABAQAAAhhhcHBsBAAAAG1udHJSR0IgWFlaIAfmAAEAAQAAAAAAAGFjc3BBUFBMAAAAAEFQUEwAAAAAAAAAAAAAAAAAAAAA",
		"AAD21gABAAAAANMtYXBwbAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACmRlc2MAAAD8AAAAMGNwcnQA",
		"AAEsAAAAUHd0cHQAAAF8AAAAFHJYWVoAAAGQAAAAFGdYWVoAAAGkAAAAFGJYWVoAAAG4AAAAFHJUUkMAAAHMAAAAIGNoYWQAAAHsAAAALGJU",
		"UkMAAAHMAAAAIGdUUkMAAAHMAAAAIG1sdWMAAAAAAAAAAQAAAAxlblVTAAAAFAAAABwARABpAHMAcABsAGEAeQAgAFAAM21sdWMAAAAAAAAA",
		"AQAAAAxlblVTAAAANAAAABwAQwBvAHAAeQByAGkAZwBoAHQAIABBAHAAcABsAGUAIABJAG4AYwAuACwAIAAyADAAMgAyWFlaIAAAAAAAAPbV",
		"AAEAAAAA0yxYWVogAAAAAAAAg98AAD2/////u1hZWiAAAAAAAABKvwAAsTcAAAq5WFlaIAAAAAAAACg4AAARCwAAyLlwYXJhAAAAAAADAAAA",
		"AmZmAADypwAADVkAABPQAAAKW3NmMzIAAAAAAAEMQgAABd7///MmAAAHkwAA/ZD///ui///9owAAA9wAAMBu//4AEUNPTU1FTlQtSU4tSEVB",
		"RP/bAEMAEAsMDgwKEA4NDhIREBMYKBoYFhYYMSMlHSg6Mz08OTM4N0BIXE5ARFdFNzhQbVFXX2JnaGc+TXF5cGR4XGVnY//bAEMBERISGBUY",
		"LxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY//AABEIABgAIAMBIgACEQEDEQH/xAAY",
		"AAADAQEAAAAAAAAAAAAAAAAABQYEAf/EACQQAAEDAwMEAwAAAAAAAAAAAAABAhEDBAUScsFBUXGxYpGy/8QAFQEBAQAAAAAAAAAAAAAAAAAA",
		"BgX/xAAkEQABAwEHBQAAAAAAAAAAAAABAAIEEQMFBhJhcbEjMmJy0f/aAAwDAQACEQMRAD8AndPVE+jfYMmg5fkvBl09hljWTbu3cITLV1Gq",
		"lfjcsQnULPk2RY1F8e0EUeSkyzIx1VdvtCchBHcYzx3HyPARuI6rCdU30jXFMm2dv4QAC9v2JViQUgncLmZbpxdZdv6QlkkAFuGhWI72PARC",
		"Aemd/i//2f/Y/+AAEEpGSUYAAQEAAAEAAQAA/+EAyEV4aWYAAE1NACoAAAAIAAMBDwACAAAAEwAAADIBEAACAAAAFAAAAEaIJQAEAAAAAQAA",
		"AFoAAAAAUEhPTkUtTUFLRS1JTi1FWElGAABQSE9ORS1NT0RFTC1JTi1FWElGAAAEAAEAAgAAAAJOAAAAAAIABQAAAAMAAACQAAMAAgAAAAJX",
		"AAAAAAQABQAAAAMAAACoAAAAAAAAADMAAAABAAAAHgAAAAEAAAAaAAAAAQAAAAAAAAABAAAABwAAAAEAAAAnAAAAAf/hAJdodHRwOi8vbnMu",
		"YWRvYmUuY29tL3hhcC8xLjAvADx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6bWV0YS8iPjxyZGY6UkRGPjxyZGY6RGVzY3JpcHRpb24g",
		"ZXhpZjpHUFNMYXRpdHVkZT0iWE1QLUdQUy01MS41MDcyIi8+PC9yZGY6UkRGPjwveDp4bXBtZXRhPv/iAihJQ0NfUFJPRklMRQABAQAAAhhh",
		"cHBsBAAAAG1udHJSR0IgWFlaIAfmAAEAAQAAAAAAAGFjc3BBUFBMAAAAAEFQUEwAAAAAAAAAAAAAAAAAAAAAAAD21gABAAAAANMtYXBwbAAA",
		"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACmRlc2MAAAD8AAAAMGNwcnQAAAEsAAAAUHd0cHQAAAF8AAAA",
		"FHJYWVoAAAGQAAAAFGdYWVoAAAGkAAAAFGJYWVoAAAG4AAAAFHJUUkMAAAHMAAAAIGNoYWQAAAHsAAAALGJUUkMAAAHMAAAAIGdUUkMAAAHM",
		"AAAAIG1sdWMAAAAAAAAAAQAAAAxlblVTAAAAFAAAABwARABpAHMAcABsAGEAeQAgAFAAM21sdWMAAAAAAAAAAQAAAAxlblVTAAAANAAAABwA",
		"QwBvAHAAeQByAGkAZwBoAHQAIABBAHAAcABsAGUAIABJAG4AYwAuACwAIAAyADAAMgAyWFlaIAAAAAAAAPbVAAEAAAAA0yxYWVogAAAAAAAA",
		"g98AAD2/////u1hZWiAAAAAAAABKvwAAsTcAAAq5WFlaIAAAAAAAACg4AAARCwAAyLlwYXJhAAAAAAADAAAAAmZmAADypwAADVkAABPQAAAK",
		"W3NmMzIAAAAAAAEMQgAABd7///MmAAAHkwAA/ZD///ui///9owAAA9wAAMBu//4AEUNPTU1FTlQtSU4tSEVBRP/bAEMAEAsMDgwKEA4NDhIR",
		"EBMYKBoYFhYYMSMlHSg6Mz08OTM4N0BIXE5ARFdFNzhQbVFXX2JnaGc+TXF5cGR4XGVnY//AAAsIAAwAEAEBEQD/xAAVAAEBAAAAAAAAAAAA",
		"AAAAAAAGBf/EACYQAAAFAwALAAAAAAAAAAAAAAABAgMSBAURBhMUFiEiMTJBg7P/2gAIAQEAAD8AhWRnt4BxSubFbqirhPUNKcjnEokZ4z46",
		"ApZElyhDpCkt0K31/RI//9k=",
	].join(""),
	clean: [
		"/9j/4AAQSkZJRgABAQAAAQABAAD/4gIoSUNDX1BST0ZJTEUAAQEAAAIYYXBwbAQAAABtbnRyUkdCIFhZWiAH5gABAAEAAAAAAABhY3NwQVBQ",
		"TAAAAABBUFBMAAAAAAAAAAAAAAAAAAAAAAAA9tYAAQAAAADTLWFwcGwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
		"AAAAAAAAAApkZXNjAAAA/AAAADBjcHJ0AAABLAAAAFB3dHB0AAABfAAAABRyWFlaAAABkAAAABRnWFlaAAABpAAAABRiWFlaAAABuAAAABRy",
		"VFJDAAABzAAAACBjaGFkAAAB7AAAACxiVFJDAAABzAAAACBnVFJDAAABzAAAACBtbHVjAAAAAAAAAAEAAAAMZW5VUwAAABQAAAAcAEQAaQBz",
		"AHAAbABhAHkAIABQADNtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADQAAAAcAEMAbwBwAHkAcgBpAGcAaAB0ACAAQQBwAHAAbABlACAASQBuAGMA",
		"LgAsACAAMgAwADIAMlhZWiAAAAAAAAD21QABAAAAANMsWFlaIAAAAAAAAIPfAAA9v////7tYWVogAAAAAAAASr8AALE3AAAKuVhZWiAAAAAA",
		"AAAoOAAAEQsAAMi5cGFyYQAAAAAAAwAAAAJmZgAA8qcAAA1ZAAAT0AAACltzZjMyAAAAAAABDEIAAAXe///zJgAAB5MAAP2Q///7ov///aMA",
		"AAPcAADAbv/bAEMAEAsMDgwKEA4NDhIREBMYKBoYFhYYMSMlHSg6Mz08OTM4N0BIXE5ARFdFNzhQbVFXX2JnaGc+TXF5cGR4XGVnY//bAEMB",
		"ERISGBUYLxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY//AABEIABgAIAMBIgACEQED",
		"EQH/xAAYAAADAQEAAAAAAAAAAAAAAAAABQYEAf/EACQQAAEDAwMEAwAAAAAAAAAAAAABAhEDBAUScsFBUXGxYpGy/8QAFQEBAQAAAAAAAAAA",
		"AAAAAAAABgX/xAAkEQABAwEHBQAAAAAAAAAAAAABAAIEEQMFBhJhcbEjMmJy0f/aAAwDAQACEQMRAD8AndPVE+jfYMmg5fkvBl09hljWTbu3",
		"cITLV1GqlfjcsQnULPk2RY1F8e0EUeSkyzIx1VdvtCchBHcYzx3HyPARuI6rCdU30jXFMm2dv4QAC9v2JViQUgncLmZbpxdZdv6QlkkAFuGh",
		"WI72PARCAemd/i//2Q==",
	].join(""),
};

/**
 * A real PNG, base64 (finish brief 3b, ruling R3: B7). A 24 x 16 palette picture with one
 * transparent colour, encoded by Pillow 12.1.1's PNG encoder (zlib-ng); every chunk has its real CRC.
 * `clean`: the encoder's file with the chunks that draw the picture: IHDR, iCCP (REAL_ICC_JPEG's
 * Display P3 profile), gAMA, cHRM (the Display P3 primaries), sBIT, PLTE, tRNS, pHYs, bKGD, IDAT,
 * IEND.
 * `upload`: the same picture from the same encoder with tIME, tEXt, zTXt, iTXt (XMP), sPLT, hIST
 * and eXIf (make, model, GPS) as well, a private chunk (prVt) before IDAT and one (caBX) after it.
 * Planted strings: Lagos-IN-TEXT, XMP-IN-ITXT, SPLT-PALETTE-NAME, PRIVATE-BEFORE-IDAT,
 * CONTENT-CREDENTIALS-AFTER-IDAT, PHONE-MAKE-IN-EXIF.
 * Both decode to the same pixels, and the upload less those nine chunks is `clean` byte for byte
 * (checked with the decoder when this was made).
 */
export const REAL_PNG = {
	width: 24,
	height: 16,
	upload: [
		"iVBORw0KGgoAAAANSUhEUgAAABgAAAAQBAMAAAD+CqKmAAABUGlDQ1BJQ0MgUHJvZmlsZQAAeJyVkL9LQlEcxT9Pi8BsiBoaGt4UDRbyDGpp",
		"UIMoGsQK1Kbn8yeoXd57EUJb/4DQf1BBc1vSYGNDQxA1RW1NTQUtJTfue4Y2NHSW++FwOPfLgcCUKURtCKg3XDu9mtAz2Zw+8oKGhifTckQ8",
		"ldpQ/PP+1seDn72bU138T6FC0bGALyBqCdsFLQKk9l2h+ACYtDPZHGgtxWWfTxXnfb7wMlvpJGg3gG5VzAJor0AkP+CXB7he21P/Kqnrw8XG",
		"9qbqAaZZoYqDoIZJE50UsT/yC14+yS6CJjZVylRw0YkjvIYiOms0sJgngo5BFAND7dzb7763X6TvHT7DckdKedn31jtwvgihdt+bXYLxUbhu",
		"C9M2PSsIBEoleDuDsSxM3EJoxynFDP/6cAKGn6R8n4GRI+i2pPw8lrJ7AsFHuGp8AwOnYhNzEySbAAAABGdBTUEAALGPC/xhBQAAACBjSFJN",
		"AAB6JgAAgIQAAQmgAAB9AAAAZ4QAAQ2IAAA6mAAAF3Dx+MpXAAAAA3NCSVQICAjb4U/gAAAAB3RJTUUH6gsVCSkHvu81PwAAABZ0RVh0TG9j",
		"YXRpb24ATGFnb3MtSU4tVEVYVG/35gQAAAAdelRYdENvbW1lbnQAAHiciwqJCNH19NP1cHV0AQAXFQNePkCGFQAAAFFpVFh0WE1MOmNvbS5h",
		"ZG9iZS54bXAAAAAAADx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6bWV0YS8iPlhNUC1JTi1JVFhUPC94OnhtcG1ldGE+sOzShgAAAB9z",
		"UExUU1BMVC1QQUxFVFRFLU5BTUUACBAgMP8AARAgMP8AAYt33UUAAAATcHJWdFBSSVZBVEUtQkVGT1JFLUlEQVQXaDTiAAAAElBMVEUAAADm",
		"FB4U0igeKNzw3BTIHtJ8DiyvAAAAAXRSTlMAQObYZgAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAAAFiS0dEAf8CLd4AAAAMaElTVAABAAEAAQAB",
		"AAEAAbMeNQgAAADAZVhJZk1NACoAAAAIAAMBDwACAAAAEwAAADIBEAACAAAAFAAAAEaIJQAEAAAAAQAAAFoAAAAAUEhPTkUtTUFLRS1JTi1F",
		"WElGAABQSE9ORS1NT0RFTC1JTi1FWElGAAAEAAEAAgAAAAJOAAAAAAIABQAAAAMAAACQAAMAAgAAAAJXAAAAAAQABQAAAAMAAACoAAAAAAAA",
		"ADMAAAABAAAAHgAAAAEAAAAaAAAAAQAAAAAAAAABAAAABwAAAAEAAAAnAAAAAdJZr5QAAACUSURBVHicFczBTQNBEETRX237hjTVJADrEEgE",
		"nCeSNwAkyGh6uK6lRrwAnlJ9rY2nnXBUM7O5YA+leP31Bl/qqPaCqmOCrrISP74DR0NPuGs4z4uRy7uoIIDlPt7/S71F5+Mn13jGAUozwcpY",
		"PSYXGVzhtSg86epzKv2JcsvTS5TZPwbMHgRq7msolyrG1HGjutz8ATpkQHMXkeLLAAAAHmNhQlhDT05URU5ULUNSRURFTlRJQUxTLUFGVEVS",
		"LUlEQVQNsqBqAAAAAElFTkSuQmCC",
	].join(""),
	clean: [
		"iVBORw0KGgoAAAANSUhEUgAAABgAAAAQBAMAAAD+CqKmAAABUGlDQ1BJQ0MgUHJvZmlsZQAAeJyVkL9LQlEcxT9Pi8BsiBoaGt4UDRbyDGpp",
		"UIMoGsQK1Kbn8yeoXd57EUJb/4DQf1BBc1vSYGNDQxA1RW1NTQUtJTfue4Y2NHSW++FwOPfLgcCUKURtCKg3XDu9mtAz2Zw+8oKGhifTckQ8",
		"ldpQ/PP+1seDn72bU138T6FC0bGALyBqCdsFLQKk9l2h+ACYtDPZHGgtxWWfTxXnfb7wMlvpJGg3gG5VzAJor0AkP+CXB7he21P/Kqnrw8XG",
		"9qbqAaZZoYqDoIZJE50UsT/yC14+yS6CJjZVylRw0YkjvIYiOms0sJgngo5BFAND7dzb7763X6TvHT7DckdKedn31jtwvgihdt+bXYLxUbhu",
		"C9M2PSsIBEoleDuDsSxM3EJoxynFDP/6cAKGn6R8n4GRI+i2pPw8lrJ7AsFHuGp8AwOnYhNzEySbAAAABGdBTUEAALGPC/xhBQAAACBjSFJN",
		"AAB6JgAAgIQAAQmgAAB9AAAAZ4QAAQ2IAAA6mAAAF3Dx+MpXAAAAA3NCSVQICAjb4U/gAAAAElBMVEUAAADmFB4U0igeKNzw3BTIHtJ8Diyv",
		"AAAAAXRSTlMAQObYZgAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAAAFiS0dEAf8CLd4AAACUSURBVHicFczBTQNBEETRX237hjTVJADrEEgEnCeS",
		"NwAkyGh6uK6lRrwAnlJ9rY2nnXBUM7O5YA+leP31Bl/qqPaCqmOCrrISP74DR0NPuGs4z4uRy7uoIIDlPt7/S71F5+Mn13jGAUozwcpYPSYX",
		"GVzhtSg86epzKv2JcsvTS5TZPwbMHgRq7msolyrG1HGjutz8ATpkQHMXkeLLAAAAAElFTkSuQmCC",
	].join(""),
};

/** One PNG chunk: a four-byte length, the type, the payload, and a CRC of zeros (the walker does not check CRCs). */
export function pngChunk(type: string, payload: Buffer | string = Buffer.alloc(0)): Buffer {
	const body = typeof payload === "string" ? Buffer.from(payload, "latin1") : payload;
	const len = Buffer.alloc(4);
	len.writeUInt32BE(body.length);
	return Buffer.concat([len, Buffer.from(type, "latin1"), body, Buffer.alloc(4)]);
}

/** A PNG-shaped buffer: the signature, then `chunks` as they are. */
export function pngOf(...chunks: Buffer[]): Buffer {
	return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunks]);
}

/**
 * An ICC profile in APP2 segments the way an encoder writes it: each segment holds
 * "ICC_PROFILE\0", its part number (from 1), the number of parts, then its slice of the profile.
 * `parts` slices of nearly equal size (an encoder starts a new part every 65,519 bytes; small
 * profiles are split here only to have several parts).
 */
export function iccSegments(profile: Buffer, parts = 1): Buffer[] {
	const size = Math.ceil(profile.length / parts);
	const segments: Buffer[] = [];
	for (let k = 0; k < parts; k++) {
		const slice = profile.subarray(k * size, Math.min(profile.length, (k + 1) * size));
		segments.push(jpegSegment(0xe2, Buffer.concat([Buffer.from("ICC_PROFILE\0", "latin1"), Buffer.from([k + 1, parts]), slice])));
	}
	return segments;
}
