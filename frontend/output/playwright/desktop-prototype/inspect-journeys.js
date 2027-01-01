async (page) => {
 const results = [];
 for (const url of ['/signup','/onboarding?step=1&preview=1','/onboarding?step=3&preview=1','/onboarding?step=4&preview=1','/onboarding?step=5&preview=1','/onboarding?step=7&preview=1','/home','/news/apple-foldable','/discover','/stocks/NVDA','/simulate','/simulate/portfolio','/simulate/picks/NVDA','/profile/taste-risk','/profile/edit']) {
  await page.goto('http://localhost:3100'+url);
  await page.waitForFunction(()=>document.querySelector('main, .stak-figma'));
  await page.waitForFunction(()=>!document.body.innerText.includes('Loading the company catalog'));
  if(url==='/discover') await page.getByRole('heading',{name:'Discover',exact:true}).waitFor();
  results.push({url,snapshot:await page.locator('body').ariaSnapshot()});
 }
 return results;
}
