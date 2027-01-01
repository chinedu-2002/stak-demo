async (page) => {
 const results=[];
 for(const url of ['/stocks/NVDA','/stocks/NVDA?ticket=1','/simulate?modal=add-confirm&symbol=NVDA','/simulate?modal=add-success&symbol=NVDA','/simulate/picks/NVDA?modal=sell-confirm','/simulate/portfolio?modal=sell-confirm&symbol=NVDA','/home?notifications=1','/my-stak','/my-stak/ai-tech','/news']) {
  await page.goto('http://localhost:3100'+url);
  await page.waitForFunction(()=>!document.body.innerText.includes('Loading the company catalog')&&document.querySelector('main'));
  if(url.startsWith('/stocks/')) await page.getByRole('button',{name:'Practice buy',exact:true}).waitFor({state:'attached'});
  if(url.includes('modal=')) await page.getByRole('dialog').waitFor();
  if(url==='/my-stak') await page.getByRole('heading',{name:'Collections',exact:true}).waitFor();
  if(url==='/my-stak/ai-tech') await page.getByRole('heading',{name:'AI & Tech',exact:true}).waitFor();
  results.push({url,snapshot:await page.locator('body').ariaSnapshot()});
 }
 return results;
}
