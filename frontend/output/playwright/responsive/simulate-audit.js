async (page) => {
	const routes = ["/simulate", "/simulate?state=empty", "/simulate/portfolio", "/simulate/picks/NVDA", "/simulate/leaderboard", "/simulate?modal=add-confirm&symbol=NVDA", "/simulate/portfolio?modal=sell-confirm&symbol=NVDA"];
	const results = [];
	for (const [width, height] of [[320, 568], [390, 844], [820, 480], [820, 1180], [1023, 768], [1920, 1080], [3840, 2160], [5120, 1440]]) {
		await page.setViewportSize({ width, height });
		for (const route of routes) {
			await page.goto(`http://localhost:3100${route}`);
			await page.locator(".sim-responsive").waitFor({ timeout: 20000 });
			const result = await page.evaluate(() => {
				const dialog = document.querySelector("dialog[open]");
				const panel = dialog?.querySelector("[data-sheet-panel]");
				const scope = panel || document.querySelector(".sim-responsive");
				const clipped = [];
				for (const p of scope.querySelectorAll("p, span")) {
					if (!p.textContent?.trim() || p.children.length || !p.getClientRects().length || p.closest(".sim-sheet-amounts")) continue;
					const r = document.createRange(); r.selectNodeContents(p);
					const bounds = r.getBoundingClientRect();
					if (bounds.right > innerWidth + 1 || bounds.left < -1) clipped.push(p.textContent.slice(0, 70));
				}
				const box = panel?.getBoundingClientRect();
				return { overflow: document.documentElement.scrollWidth - innerWidth, clipped, panel: box ? { x: box.x, y: box.y, right: box.right, bottom: box.bottom, height: box.height, scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight } : null };
			});
			results.push({ width, height, route, ...result });
			if (width === 320 || width === 820 && height === 480 && route.includes("modal")) await page.screenshot({ path: `output/playwright/responsive/sim-${width}-${height}-${routes.indexOf(route)}.png`, fullPage: !route.includes("modal") });
		}
	}
	return { checked: results.length, issues: results.filter(r => r.overflow > 1 || r.clipped.length || r.panel && (r.panel.x < -1 || r.panel.y < -1 || r.panel.right > r.width + 1 || r.panel.bottom > r.height + 1)), sheets: results.filter(r => r.panel).map(r => ({ width: r.width, height: r.height, route: r.route, panel: r.panel })) };
}
