async (page) => {
 const errors=[];
 const onError=error=>errors.push(error.message);
 page.on('pageerror',onError);
 await page.goto('http://localhost:3100/discover');
 await page.getByRole('heading',{name:'Discover',exact:true}).waitFor();
 const button=page.getByRole('button',{name:/^(Save .* to|Unsave .* from) My STAK$/});
 await button.waitFor();
 const label=await button.getAttribute('aria-label');
 const ticker=label.match(/^(?:Save|Unsave) (\S+)/)[1];
 const wasSaved=label.startsWith('Unsave ');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('stak.guest.v2')));
 const check=(condition,message)=>{if(!condition)throw new Error(message);};
 const steps=[];
 for(const expected of [!wasSaved,wasSaved,!wasSaved,wasSaved]) {
  await button.click();
  const expectedLabel=expected?`Unsave ${ticker} from My STAK`:`Save ${ticker} to My STAK`;
  await page.getByRole('button',{name:expectedLabel,exact:true}).waitFor();
  const data=await read();
  check(data.saves.some(item=>item.ticker===ticker)===expected,'Save persistence disagrees with toggle');
  check(await button.getAttribute('aria-pressed')===String(expected),'Accessible state disagrees with toggle');
  check(data.deck.order[data.deck.index]===ticker,'Toggling advanced or replaced the current card');
  steps.push({saved:expected,label:await button.innerText()});
 }
 await page.reload();
 await page.getByRole('button',{name:wasSaved?`Unsave ${ticker} from My STAK`:`Save ${ticker} to My STAK`,exact:true}).waitFor();
 const beforePreview=await read();
 await page.goto('http://localhost:3100/discover?state=saved');
 const preview=page.getByRole('button',{name:/^Unsave .* from My STAK$/});
 await preview.waitFor();
 const previewTicker=(await preview.getAttribute('aria-label')).match(/^Unsave (\S+)/)[1];
 await preview.click();
 await page.getByRole('button',{name:`Save ${previewTicker} to My STAK`,exact:true}).waitFor();
 check(!new URL(page.url()).searchParams.has('state'),'Saved preview did not clear');
 check(!(await read()).saves.some(item=>item.ticker===previewTicker),'Saved preview did not unsave');
 // Restore the previously saved status when the preview referred to an actual saved stock.
 if(beforePreview.saves.some(item=>item.ticker===previewTicker)) {
  await page.getByRole('button',{name:`Save ${previewTicker} to My STAK`,exact:true}).click();
  await page.getByRole('button',{name:`Unsave ${previewTicker} from My STAK`,exact:true}).waitFor();
 }
 page.off('pageerror',onError);
 return {ticker,steps,reload:true,savedPreview:true,errors};
}
