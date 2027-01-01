async (page) => {
	const out=[];
	for (const [width,height] of [[320,568],[390,844],[640,480]]) {
		await page.setViewportSize({width,height});
		await page.goto('http://localhost:3100/onboarding?step=3&preview=1&hold=1');
		await page.locator('h1').waitFor();
		await page.evaluate(()=>document.fonts.ready);
		out.push(await page.evaluate(()=>{
			const issues=[];
			const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
			while(w.nextNode()){
				const n=w.currentNode,e=n.parentElement;
				if(!n.textContent.trim()||e.closest('script,style,svg,[aria-hidden="true"]'))continue;
				let visible=true;
				for(let p=e;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)visible=false;}
				if(!visible)continue;
				const r=document.createRange();r.selectNodeContents(n);
				for(const b of r.getClientRects())if(b.width&&(b.left < -1||b.right >innerWidth+1))issues.push(n.textContent.trim());
			}
			return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,issues};
		}));
		await page.screenshot({path:`output/playwright/responsive/swipe-fixed-${width}.png`,fullPage:true});
	}
	return out;
}
