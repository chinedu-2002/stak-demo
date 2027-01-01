async (page) => {
  const routes = [
    ['/home','h1'], ['/discover','h1'], ['/discover/end?preview=1','h1'], ['/my-stak','h1'],
    ['/news','h1'], ['/profile','h1'], ['/profile/edit','h1'], ['/profile/taste-risk','h1'],
    ['/simulate','.sim-responsive'], ['/simulate?state=empty','.sim-responsive'], ['/simulate/portfolio','.sim-responsive'],
    ['/simulate/leaderboard','.sim-responsive'], ['/simulate/picks/NVDA','.sim-responsive'], ['/stocks/NVDA','[data-scrollbar], main']
  ];
  const results = [], errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  for (const [width,height] of [[320,568],[1024,768],[1366,768],[1440,900],[1799,1000],[1800,1000],[1920,1080],[2560,1440],[3840,2160],[5120,1440]]) {
    await page.setViewportSize({width,height});
    for (const [route,selector] of routes) {
      await page.goto('http://localhost:3100'+route);
      if(route.startsWith('/stocks')) await page.getByText('Numbers that matter',{exact:true}).first().waitFor({timeout:15000});
      else await page.locator(selector).first().waitFor({timeout:15000});
      await page.evaluate(()=>document.fonts.ready);
      const row=await page.evaluate(()=>{
        const visible=e=>{for(let p=e;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0||p.getAttribute('aria-hidden')==='true'||p.classList.contains('sr-only'))return false;}return true;};
        const cuts=[],texts=[];
        const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        while(walk.nextNode()) {
          const node=walk.currentNode,e=node.parentElement;
          if(!node.textContent.trim()||!visible(e)||e.closest('script,style,svg'))continue;
          let scroll=false;
          for(let p=e;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(['auto','scroll'].includes(s.overflowX)&&p.scrollWidth>p.clientWidth+1)scroll=true;}
          if(scroll)continue;
          const r=document.createRange();r.selectNodeContents(node);
          for(const b of r.getClientRects()){
            if(!b.width||!b.height)continue;
            if(b.left < -1 || b.right>innerWidth+1)cuts.push({text:node.textContent.trim().slice(0,75),x:b.x,right:b.right});
            texts.push({text:node.textContent.trim().slice(0,65),el:e,x:b.x,y:b.y,r:b.right,b:b.bottom});
          }
        }
        const overlaps=[];
        for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
          const a=texts[i],b=texts[j];
          if(a.el===b.el||a.el.contains(b.el)||b.el.contains(a.el))continue;
          if(a.el.closest('[data-slot]')||b.el.closest('[data-slot]'))continue;
          if(a.el.closest('[data-node-id]')&&b.el.closest('[data-node-id]'))continue;
          if(Math.min(a.r,b.r)-Math.max(a.x,b.x)>6&&Math.min(a.b,b.b)-Math.max(a.y,b.y)>5)overlaps.push([a.text,b.text]);
        }
        return {regime:document.documentElement.dataset.stakSize,zoom:document.documentElement.style.getPropertyValue('--stak-zoom'),layout:document.documentElement.style.getPropertyValue('--stak-vw'),overflow:document.documentElement.scrollWidth-innerWidth,cuts:cuts.slice(0,10),overlaps:overlaps.slice(0,10)};
      });
      results.push({width,height,route,...row});
      if([1024,1800,1920,5120].includes(width)&&['/home','/my-stak','/simulate','/stocks/NVDA'].includes(route))await page.screenshot({path:`output/playwright/responsive/size-only-${width}-${route.slice(1).replaceAll('/','-')}.png`,fullPage:width<=1920});
    }
  }
  return {checked:results.length,issues:results.filter(x=>x.overflow>1||x.cuts.length||x.overlaps.length),regimes:results.filter(x=>x.route==='/home').map(({width,regime,zoom,layout})=>({width,regime,zoom,layout})),errors};
}
