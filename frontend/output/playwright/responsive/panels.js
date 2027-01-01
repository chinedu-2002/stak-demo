async (page) => {
	for (const [width,height] of [[820,1180],[3840,2160],[5120,1440]]) {
		await page.setViewportSize({width,height});
		for (const route of ['home','discover']) {
			await page.goto(`http://localhost:3100/${route}`);
			await page.locator('h1').waitFor();
			await page.evaluate(()=>document.fonts.ready);
			await page.screenshot({path:`output/playwright/responsive/panel-${route}-${width}.png`,fullPage:width===820});
		}
	}
	return 'Captured tablet, 4K, and ultrawide Home and Discover.';
}
