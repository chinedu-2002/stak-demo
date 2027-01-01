async page => {
	await page.setViewportSize({width:1440,height:1024});
	await page.goto('http://localhost:3100/home?nav=open',{waitUntil:'domcontentloaded'});
	await page.locator('[data-node-id="2:449"]').waitFor({timeout:20000});
	const geometry=await page.evaluate(()=>{
		const sidebar=document.querySelector('aside[data-nav]');
		const articles=[...document.querySelectorAll('article')];
		return {
			entry:[...document.scripts].map(s=>s.getAttribute('src')).filter(Boolean),
			sidebar:sidebar?{width:sidebar.getBoundingClientRect().width,nav:sidebar.getAttribute('data-nav')}:null,
			stories:articles.map(el=>({classes:el.className,width:el.getBoundingClientRect().width,rotate:getComputedStyle(el).rotate})),
			marketTitle:document.querySelector('[data-node-id="2:449"]')?.textContent,
			newDesign:!!document.querySelector('.native-home,.home-native-content'),
		};
	});
	await page.screenshot({path:'output/playwright/responsive/restored-home-1440.png',fullPage:true});
	return geometry;
}
