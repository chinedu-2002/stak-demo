async (page) => {
  const old = await page.context().newPage();
  const base='C:/Users/Emmanuel Enenta/Documents/GitHub/stak-demo/output/recovery/pre-netflix-assets/';
  await old.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.isNavigationRequest()&&url.origin==='http://localhost:3100')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/index-B_ndb2xe.css"></head><body><div id="app"></div><script type="module" src="/assets/index-C1Mkkkh3.js"></script></body></html>'});
    if(url.pathname.startsWith('/assets/'))return route.fulfill({path:base+url.pathname.split('/').pop()});
    return route.continue();
  });
  const measure=()=>{
    const root=document.querySelector('.stak-canvas'),out=[];
    const visit=(el,path)=>{
      if(el.closest('svg,script,style'))return;
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      if(r.width&&r.height&&s.display!=='none'&&s.visibility!=='hidden')out.push({key:path,tag:el.tagName,cls:el.getAttribute('class'),text:el.children.length?'':el.textContent?.trim(),x:r.x,y:r.y,w:r.width,h:r.height,font:s.fontSize,color:s.color,bg:s.backgroundColor});
      Array.from(el.children).forEach((child,i)=>visit(child,path+'.'+i));
    };
    visit(root,'canvas');
    return out;
  };
  const results=[];
  for(const [oldW,oldH,newW,newH,scale] of [[1536,864,1920,1080,1.25],[2048,1152,2560,1440,1.25],[2048,1152,3840,2160,1.875]]){
    await old.setViewportSize({width:oldW,height:oldH});
    await page.setViewportSize({width:newW,height:newH});
    for(const route of ['/home','/discover','/my-stak','/news','/profile','/simulate']){
      const ready=route==='/simulate'?'.sim-responsive':'h1';
      await old.goto('http://localhost:3100'+route+'?nav=open');
      await old.locator(ready).first().waitFor({timeout:15000});
      await old.evaluate(()=>document.fonts.ready);
      const before=await old.evaluate(measure);
      await page.goto('http://localhost:3100'+route+'?nav=open');
      await page.locator(ready).first().waitFor({timeout:15000});
      await page.evaluate(()=>document.fonts.ready);
      const after=await page.evaluate(measure),map=new Map(after.map(x=>[x.key,x]));
      const mismatches=[],geometry=[];
      for(const a of before){
        const b=map.get(a.key);
        if(!b){mismatches.push({key:a.key,missing:true});continue;}
        if(a.tag!==b.tag||a.cls!==b.cls||a.text!==b.text||a.color!==b.color||a.bg!==b.bg)mismatches.push({key:a.key,before:a,after:b});
        const diffs={x:Math.abs(b.x-a.x*scale),y:Math.abs(b.y-a.y*scale),w:Math.abs(b.w-a.w*scale),h:Math.abs(b.h-a.h*scale)};
        if(Math.max(...Object.values(diffs))>2.5)geometry.push({key:a.key,text:a.text,cls:a.cls,diffs,before:[a.x,a.y,a.w,a.h],after:[b.x,b.y,b.w,b.h]});
      }
      results.push({route,oldW,newW,scale,before:before.length,after:after.length,mismatches:mismatches.slice(0,12),geometry:geometry.slice(0,18)});
      if(newW===1920){await old.screenshot({path:`output/playwright/responsive/proof-old-${route.slice(1)}.png`,fullPage:true});await page.screenshot({path:`output/playwright/responsive/proof-new-${route.slice(1)}.png`,fullPage:true});}
    }
  }
  await old.close();
  return {checked:results.length,results:results.map(r=>({...r,mismatchCount:r.mismatches.length,geometryCount:r.geometry.length,mismatches:r.mismatches.slice(0,2),geometry:r.geometry.slice(0,4)}))};
}
