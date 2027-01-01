async (page) => {
 const toggle=page.getByRole('button',{name:/^(Save .* to|Unsave .* from) My STAK$/});
 await toggle.waitFor();
 const ticker=(await toggle.getAttribute('aria-label')).match(/^(?:Save|Unsave) (\S+)/)[1];
 if((await toggle.getAttribute('aria-pressed'))==='true') await toggle.click();
 await page.getByRole('button',{name:`Save ${ticker} to My STAK`,exact:true}).waitFor();
 await toggle.click();
 await page.getByRole('button',{name:`Unsave ${ticker} from My STAK`,exact:true}).waitFor();
 await page.getByText('Saved to My STAK',{exact:true}).last().waitFor();
 await toggle.click();
 await page.getByRole('button',{name:`Save ${ticker} to My STAK`,exact:true}).waitFor();
 const confirmation=page.getByText('Removed from My STAK',{exact:true}).last();
 await confirmation.waitFor();
 const status=page.getByRole('status').filter({hasText:'Removed from My STAK'});
 if(await status.count()!==1) throw new Error('Unsave status was not announced');
 if(await page.getByText('Saved to My STAK',{exact:true}).count()) throw new Error('Stale saved confirmation remains');
 await page.screenshot({path:'output/playwright/desktop-prototype/unsaved-confirmation.png'});
 await confirmation.waitFor({state:'hidden',timeout:5000});
 return {ticker,savedConfirmation:true,unsavedConfirmation:true,liveAnnouncement:true,autoDismiss:true};
}
