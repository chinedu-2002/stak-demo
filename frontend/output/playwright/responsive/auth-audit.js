async (page) => {
	const sizes = [[320, 568], [844, 390], [3840, 2160]];
	const routes = ["login", "forgot-password", "reset-password"];
	const results = [];
	for (const [width, height] of sizes) {
		await page.setViewportSize({ width, height });
		for (const route of routes) {
			await page.goto(`http://localhost:3200/${route}`, { waitUntil: "domcontentloaded" });
			await page.locator("h1").first().waitFor({ timeout: 20000 });
			const geometry = await page.evaluate(() => {
				const root = document.querySelector("[data-scroll-root]");
				const screen = document.querySelector(".original-auth-screen");
				const heading = document.querySelector("h1").getBoundingClientRect();
				const brand = screen?.querySelector(":scope > a")?.getBoundingClientRect();
				const bounds = [...document.querySelectorAll("input, form button, form a, h1")].map(el => {
					const r = el.getBoundingClientRect();
					return { text: el.textContent?.trim() || el.getAttribute("name"), x: r.x, right: r.right, width: r.width };
				});
				return { viewport: innerWidth, scrollWidth: root?.scrollWidth, clientWidth: root?.clientWidth, formWidth: screen?.querySelector(".max-w-sm")?.getBoundingClientRect().width, headingTop: heading.top, brandBottom: brand?.bottom, bounds };
			});
			const actions = page.locator(".original-auth-screen button, .original-auth-screen a");
			const unreachable = [];
			for (const action of await actions.all()) {
				await action.scrollIntoViewIfNeeded();
				const rect = await action.boundingBox();
				if (rect && (rect.y < -1 || rect.y + rect.height > height + 1)) unreachable.push(await action.textContent());
			}
			await page.screenshot({ path: `output/playwright/responsive/original-${route}-${width}x${height}.png` });
			const overflow = geometry.bounds.filter(r => r.x < -1 || r.right > width + 1);
			results.push({ route, width, height, passed: !overflow.length && !unreachable.length && geometry.scrollWidth <= geometry.clientWidth + 1 && (!geometry.brandBottom || geometry.headingTop >= geometry.brandBottom + 8), overflow, unreachable, geometry });
		}
	}
	return results;
}
