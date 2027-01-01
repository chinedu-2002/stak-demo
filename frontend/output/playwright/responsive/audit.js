async (page) => {
  const results = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const routes = ['/home', '/discover', '/discover/end?preview=1', '/login', '/signup', ...Array.from({length:8}, (_,i) => `/onboarding?step=${i+1}&preview=1&hold=1`)];
  const sizes = [[320,568], [640,480], [820,1180], [1023,768], [3840,2160], [5120,1440], [7680,4320]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    for (const route of routes) {
      await page.goto('http://localhost:3100' + route);
      await page.locator('h1').first().waitFor({timeout:15000});
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const layout = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const issues = [];
        const visible = el => {
          for (let e = el; e && e !== document.body; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || e.getAttribute('aria-hidden') === 'true' || e.classList.contains('sr-only') || (e.tagName === 'DIALOG' && !e.open)) return false;
          }
          return true;
        };
        const texts = [];
        const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (!node.textContent.trim() || !visible(node.parentElement)) continue;
          if (node.parentElement.closest('script,style,svg')) continue;
          let scrolls = false;
          for (let p = node.parentElement; p && p !== document.body; p = p.parentElement) {
            if (['auto','scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) scrolls = true;
          }
          if (scrolls) continue;
          const range = document.createRange(); range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (!r.width || !r.height) continue;
            if (r.left < -1 || r.right > width + 1) issues.push({text:node.textContent.trim().slice(0,60),left:Math.round(r.left),right:Math.round(r.right)});
            if (r.width > 1 && r.height > 1) texts.push({el:node.parentElement,text:node.textContent.trim().slice(0,70),left:r.left,right:r.right,top:r.top,bottom:r.bottom});
          }
        }
        const overlaps = [];
        for (let i=0;i<texts.length;i++) for (let j=i+1;j<texts.length;j++) {
          const a=texts[i],b=texts[j];
          if (a.el===b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
          if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>6 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>5) overlaps.push([a.text,b.text]);
        }
        return {regime:document.documentElement.dataset.stakSize,scrollWidth:document.documentElement.scrollWidth,width,issues:issues.slice(0,12),overlaps:overlaps.slice(0,12),heading:document.querySelector('h1')?.textContent};
      });
      results.push({width,height,route,...layout});
      if ((width===320 || width===820) && ['/login','/signup','/onboarding'].some(r=>route.startsWith(r))) await page.screenshot({path:`output/playwright/responsive/web-${width}-${routes.indexOf(route)}.png`,fullPage:true});
    }
  }
  return {checked:results.length,issues:results.filter(r=>r.scrollWidth>r.width+1||r.issues.length||r.overlaps.length),errors};
}
