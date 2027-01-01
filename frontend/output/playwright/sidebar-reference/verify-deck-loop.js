async (page) => {
  const errors = [];
  const onConsole = message => {
    if (message.type() === 'error') errors.push(message.text());
  };
  page.on('console', onConsole);
  await page.reload();
  await page.getByRole('heading', { name: 'Discover · Today’s deck', exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole('article').waitFor();
  const snapshot = await page.locator('body').ariaSnapshot();
  await page.screenshot({ path: 'output/playwright/sidebar-reference/deck-loop-after.png' });
  const beforeReload = await page.evaluate(() => JSON.parse(localStorage.getItem('stak.guest.v2')));
  await page.reload();
  await page.getByRole('article').waitFor();
  const afterReload = await page.evaluate(() => JSON.parse(localStorage.getItem('stak.guest.v2')));
  page.off('console', onConsole);
  return {
    url: page.url(),
    savedNVDA: afterReload.saves.some(save => save.ticker === 'NVDA'),
    firstCard: afterReload.deck.order[0],
    deckPreservedAcrossReload: JSON.stringify(beforeReload.deck) === JSON.stringify(afterReload.deck),
    updateLoopErrors: errors.filter(error => /Maximum update depth|infinite loop/.test(error)),
    snapshot,
  };
}
