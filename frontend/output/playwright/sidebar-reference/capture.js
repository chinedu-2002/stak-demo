async (page) => {
  const output = 'output/playwright/sidebar-reference';
  const reports = [];
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('aside img')].map(image => image.decode()));
  });
  await page.waitForFunction(() => document.querySelectorAll('aside span > svg').length === 3);
  const rail = page.getByRole('complementary');
  const report = async (state) => {
    const geometry = await rail.evaluate(element => {
      const rect = node => {
        const box = node.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      return {
        rail: rect(element),
        fontsLoaded: document.fonts.status,
        devicePixelRatio: window.devicePixelRatio,
        assets: [...element.querySelectorAll('img, span > svg')].map(node => ({
          source: node.getAttribute('src') || node.parentElement.style.cssText,
          geometry: rect(node),
          loaded: node instanceof HTMLImageElement ? node.complete && node.naturalWidth > 0 : true,
          visible: getComputedStyle(node.parentElement).opacity !== '0',
        })),
        labels: [...element.querySelectorAll('nav a')].map(node => ({
          text: node.textContent,
          geometry: rect(node),
          font: getComputedStyle(node.querySelector('span span')).font,
        })),
      };
    });
    reports.push({ state, ...geometry });
    await rail.screenshot({ path: `${output}/browser-${state}.png`, scale: 'css' });
    await page.screenshot({ path: `${output}/page-${state}.png`, scale: 'css' });
  };
  await report('open');
  await page.getByRole('button', { name: 'Hide navigation', exact: true }).click();
  await page.mouse.move(600, 600);
  await page.waitForFunction(() => {
    const rail = document.querySelector('aside');
    return rail?.dataset.nav === 'closed' && rail.getBoundingClientRect().width === 72;
  });
  console.log(await page.locator('body').ariaSnapshot());
  await report('closed');
  await page.getByRole('button', { name: 'Show navigation', exact: true }).click();
  await page.mouse.move(600, 600);
  await page.waitForFunction(() => {
    const rail = document.querySelector('aside');
    return rail?.dataset.nav === 'open' && rail.getBoundingClientRect().width === 216;
  });
  console.log(await page.locator('body').ariaSnapshot());
  return { reports, roundTrip: 'open -> closed -> open', finalWidth: await rail.evaluate(element => element.getBoundingClientRect().width) };
}
