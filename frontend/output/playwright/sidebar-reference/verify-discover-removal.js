async (page) => {
  const errors = [];
  const onConsole = message => {
    if (message.type() === 'error') errors.push(message.text());
  };
  page.on('console', onConsole);
  const check = async label => {
    await page.getByRole('heading', { name: 'Discover', exact: true }).waitFor({ timeout: 15000 });
    await page.getByRole('article').first().waitFor();
    const snapshot = await page.locator('body').ariaSnapshot();
    if (snapshot.includes('Today’s deck') || snapshot.includes('↵ Practice buy')) throw new Error('Deleted example content is still rendered');
    if (await page.locator('[data-stak-example]').count()) throw new Error('Deleted example wrapper is still rendered');
    if (await page.getByRole('article').count() !== 3) throw new Error('Expected the main three-card deck');
    return { label, url: page.url(), cards: await page.getByRole('article').count() };
  };
  const results = [await check('old example URL')];
  await page.goto('http://localhost:3100/discover');
  results.push(await check('main Discover URL'));
  await page.goto('http://localhost:3100/discover/end?preview=1&variant=example');
  await page.getByRole('heading', { name: 'Deck complete', exact: true }).waitFor();
  const receipt = await page.locator('body').ariaSnapshot();
  const again = page.getByRole('button').filter({ hasText: /again/i });
  if (await again.count() !== 1) throw new Error(`Expected one replay action: ${receipt}`);
  await again.click();
  results.push(await check('receipt replay'));
  if (new URL(page.url()).searchParams.has('variant')) throw new Error('Receipt forwarded deleted example variant');
  await page.screenshot({ path: 'output/playwright/sidebar-reference/discover-example-removed.png' });
  page.off('console', onConsole);
  return { results, runtimeErrors: errors.filter(error => /Maximum update depth|Uncaught|Failed to fetch dynamically imported module/.test(error)), snapshot: await page.locator('body').ariaSnapshot() };
}
