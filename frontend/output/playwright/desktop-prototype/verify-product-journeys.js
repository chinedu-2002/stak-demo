async (page) => {
 await page.addInitScript(()=>{
  if(window.__elementMotionInstrumented)return;
  window.__elementMotionInstrumented=true;
  window.__elementMotions=[];
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){window.__elementMotions.push({duration:options?.duration,easing:options?.easing});return animate.call(this,frames,options);};
 });
 await page.goto('http://localhost:3100/home');
 const guestBefore=await page.evaluate(()=>localStorage.getItem('stak.guest.v2'));
 await page.evaluate(()=>localStorage.removeItem('stak.guest.v2'));
 const results=[];
 const errors=[];
 const onError=error=>errors.push(error.message);
 page.on('pageerror',onError);
 const check=(condition,message)=>{if(!condition)throw new Error(message);};
 const settle=async()=>{await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await page.waitForFunction(()=>!window.__motion?.some(m=>!m.finished&&!m.error));};
 const motion=()=>page.evaluate(()=>[...new Map((window.__motion??[]).map(m=>[m.started+JSON.stringify(m.types),{types:m.types,motion:m.motion,duration:m.duration,animation:m.animation,error:m.error}])).values()]);
 const click=async(name,scope=page)=>{await scope.getByRole('button',{name,exact:true}).click();await settle();};
 const test=async(name,run)=>{
  try {await run();results.push({name,passed:true,url:page.url(),motion:await motion(),elementMotion:await page.evaluate(()=>window.__elementMotions??[])});}
  catch(error){results.push({name,passed:false,error:String(error),url:page.url(),snapshot:await page.locator('body').ariaSnapshot(),motion:await motion()});}
 };
 await test('Simulate: Buy, browser Back, custom amount, confirmation and receipt',async()=>{
  await page.goto('http://localhost:3100/simulate');
  await click('1W',page.getByRole('group',{name:'Chart range'}));
  await click('Buy PLTR');
  await page.getByRole('dialog').waitFor();
  await page.goBack();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  check(new URL(page.url()).pathname==='/simulate','Browser Back left Simulate');
  await click('Buy PLTR');
  const ticket=page.getByRole('dialog');
  await click('$10',ticket);
  await click('Confirm practice buy',ticket);
  await page.getByRole('dialog',{name:'Order filled',exact:true}).waitFor();await settle();
  await click('Keep exploring',page.getByRole('dialog'));
  await page.getByRole('dialog').waitFor({state:'hidden'});await settle();
 });
 await test('Portfolio: sort, sell sheet, partial sell and receipt navigation',async()=>{
  await page.goto('http://localhost:3100/simulate/portfolio');
  await click('Newest');
  await click('Sell NVDA');
  const ticket=page.getByRole('dialog',{name:'Sell NVDA?',exact:true});
  await ticket.waitFor();
  await click('Half',ticket);
  await click('Sell',ticket);
  await page.getByRole('dialog',{name:/^(Order filled|Position closed)$/}).waitFor();await settle();
  await click('View portfolio',page.getByRole('dialog'));
  await page.waitForURL('**/simulate/portfolio');await settle();
 });
 await test('Pick detail: range, sell sheet, Escape restores focus',async()=>{
  await page.goto('http://localhost:3100/simulate/picks/NVDA');
  await click('1W',page.getByRole('group',{name:'Chart range'}));
  await click('Sell');
  await page.getByRole('dialog',{name:'Sell NVDA?',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'hidden'});await settle();
  check(await page.getByRole('button',{name:'Sell',exact:true}).evaluate(node=>document.activeElement===node),'Sell focus was not restored');
 });
 await test('Home to News article: Add to STAK and saved-stock destination',async()=>{
  await page.goto('http://localhost:3100/home');
  await page.getByRole('link',{name:/^Market Mood High volatility/}).click();
  await page.getByRole('heading',{name:'News',exact:true}).waitFor();
  await page.getByRole('link',{name:/Apple climbs 5%/}).click();
  await page.getByRole('heading',{name:'Apple climbs 5% on foldable iPhone push',exact:true}).waitFor();
  await click('Add to STAK');
  await page.getByRole('link',{name:/View AAPL in My STAK/}).waitFor();
  await page.getByRole('link',{name:/View AAPL in My STAK/}).click();
  await page.getByRole('button',{name:'Practice buy',exact:true}).waitFor();await settle();
  check(new URL(page.url()).pathname==='/stocks/AAPL','Saved news destination wrong');
 });
 await test('Discover: Save, advance and Learn more',async()=>{
  await page.goto('http://localhost:3100/discover');
  await page.getByRole('heading',{name:'Discover',exact:true}).waitFor();
  const save=page.getByRole('button',{name:/^Save .* to My STAK$/});
  if(await save.count()) await save.click();
  await click('Pass, next card');
  await click('Learn more');
  await page.getByRole('button',{name:'Practice buy',exact:true}).waitFor();await settle();
  check(new URL(page.url()).pathname.startsWith('/stocks/'),'Discover Learn more failed');
 });
 await test('Stock: Save/Unsave morph, range, stat benchmark, buy and receipt',async()=>{
  await page.goto('http://localhost:3100/stocks/NVDA');
  await page.getByRole('button',{name:'Practice buy',exact:true}).waitFor();
  const save=page.getByRole('button',{name:/^(Save|Unsave)$/});
  await save.click();await settle();
  await click('1W',page.getByRole('group',{name:'Chart range'}));
  await page.getByRole('button',{name:/^P\/E ratio/}).click();
  await page.keyboard.press('Escape');
  await click('Practice buy');
  await page.getByRole('dialog',{name:'Buy NVDA?',exact:true}).waitFor();
  await click('$10',page.getByRole('dialog'));
  await click('Confirm practice buy',page.getByRole('dialog'));
  await page.getByRole('dialog',{name:'Order filled',exact:true}).waitFor();await settle();
  await click('Keep exploring',page.getByRole('dialog'));
  await page.getByRole('dialog').waitFor({state:'hidden'});await settle();
 });
 await test('My STAK: performance range, collection, stock detail and Back',async()=>{
  await page.goto('http://localhost:3100/my-stak');
  await click('1W',page.getByRole('group',{name:'Performance range'}));
  await page.getByRole('link',{name:/^AI & Tech /}).click();
  await page.getByRole('heading',{name:'AI & Tech',exact:true}).waitFor();
  await page.getByRole('link',{name:/MSFT/}).click();
  await page.getByRole('button',{name:'Practice buy',exact:true}).waitFor();
  await click('Back');
  await page.getByRole('heading',{name:'AI & Tech',exact:true}).waitFor();
 });
 await test('Notifications: mark read, Escape, focus return and row destination',async()=>{
  await page.goto('http://localhost:3100/home');
  await page.getByRole('button',{name:/^Notifications/}).click();
  await page.getByRole('dialog',{name:'Notifications',exact:true}).waitFor();
  await click('Mark all read',page.getByRole('dialog'));
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'hidden'});
  check(await page.getByRole('button',{name:/^Notifications/}).evaluate(node=>document.activeElement===node),'Bell focus was not restored');
  await page.getByRole('button',{name:/^Notifications/}).click();
  await page.getByRole('button',{name:/Your daily brief is ready/}).click();
  await page.getByRole('heading',{name:'News',exact:true}).waitFor();
 });
 await test('Profile edit: save name and return',async()=>{
  await page.goto('http://localhost:3100/profile/edit');
  await page.getByRole('textbox',{name:'DISPLAY NAME',exact:true}).fill('Hamza');
  await click('Save changes');
  await page.getByRole('heading',{name:'Profile',exact:true}).waitFor();
 });
 page.off('pageerror',onError);
 await page.evaluate(value=>{if(value===null)localStorage.removeItem('stak.guest.v2');else localStorage.setItem('stak.guest.v2',value);},guestBefore);
 return {results,errors};
}
