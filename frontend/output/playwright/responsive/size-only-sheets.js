async (page) => {
  const out=[];
  const routes=['/discover','/simulate?modal=add-confirm&symbol=NVDA','/simulate/portfolio?modal=sell-confirm&symbol=NVDA','/stocks/NVDA?ticket=1','/stocks/AAPL?variant=example&ticket=1'];
  for(const [width,height] of [[1920,768],[1920,480]]){
    await page.setViewportSize({width,height});
    for(const route of routes){
      await page.goto('http://localhost:3100'+route);
      if(route==='/discover') {await page.getByText('Practice buy',{exact:true}).waitFor({timeout:15000});await page.getByText('Practice buy',{exact:true}).click();}
      const panel=page.locator('dialog[open] [data-sheet-panel]');
      await panel.waitFor({timeout:15000});
      await page.evaluate(()=>document.fonts.ready);
      const result=await panel.evaluate(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,panelHeight:r.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,constrained:el.closest('dialog').hasAttribute('data-sheet-constrained')};});
      out.push({width,height,route,...result});
      if(width===1920||width===1024)await page.screenshot({path:`output/playwright/responsive/sheet-size-only-${width}-${height}-${routes.indexOf(route)}.png`});
    }
  }
  return{checked:out.length,issues:out.filter(x=>x.x<0||x.y<0||x.right>x.width+1||x.bottom>x.height+1),short:out.filter(x=>x.width===1920&&x.height===768)};
}
