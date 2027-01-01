async page => {
	await page.setViewportSize({width:1440,height:1024});
	await page.goto('http://localhost:3100/home?nav=open',{waitUntil:'domcontentloaded'});
	await page.locator('[data-node-id="2:449"]').waitFor({timeout:20000});
	await page.evaluate(()=>document.fonts.ready);
	await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
	const home=await page.evaluate(()=>({
		entry:[...document.scripts].map(s=>s.getAttribute('src')).filter(Boolean),
		sidebar:document.querySelector('aside[data-nav]')?.getBoundingClientRect().width,
		rotations:[...document.querySelectorAll('article')].map(el=>getComputedStyle(el).rotate),
		newDesign:!!document.querySelector('.native-home,.home-native-content'),
		fontStatus:document.fonts.status,
	}));
	await page.screenshot({path:'output/playwright/responsive/source-restored-home-1440.png',fullPage:true});
	await page.goto('http://localhost:3100/simulate?nav=open',{waitUntil:'domcontentloaded'});
	await page.waitForFunction(()=>[...document.querySelectorAll('main p')].some(el=>getComputedStyle(el).fontSize==='13px' && el.textContent?.trim() && !el.closest('.sr-only')),{timeout:20000});
	await page.evaluate(()=>document.fonts.ready);
	const simulate=await page.evaluate(()=>({
		rootFont:getComputedStyle(document.documentElement).fontSize,
		paragraphs:[...document.querySelectorAll('main p')].filter(el=>!el.closest('[aria-hidden="true"],.sr-only')).map(el=>({text:el.textContent?.trim().slice(0,100),font:getComputedStyle(el).fontSize})),
		newDesign:!!document.querySelector('.native-content,.native-simulate'),
	}));
	return {home,simulate};
}
