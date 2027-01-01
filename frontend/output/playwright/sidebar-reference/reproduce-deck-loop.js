async (page) => {
  const errors = [];
  const onConsole = message => {
    if (message.type() === 'error') errors.push(message.text());
  };
  page.on('console', onConsole);
  await page.evaluate(() => {
    const raw = localStorage.getItem('stak.guest.v2');
    if (!raw) throw new Error('Expected an initialized isolated guest');
    localStorage.setItem('stak.qa.guest.backup', raw);
    const guest = JSON.parse(raw);
    guest.saves = [...guest.saves.filter(save => save.ticker !== 'NVDA'), { ticker: 'NVDA', savedAt: Date.now(), priceAtSave: 122.1 }];
    guest.deck = null;
    localStorage.setItem('stak.guest.v2', JSON.stringify(guest));
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Something went wrong', exact: true }).waitFor({ timeout: 15000 });
  await page.screenshot({ path: 'output/playwright/sidebar-reference/deck-loop-before.png' });
  page.off('console', onConsole);
  return { text: (await page.locator('body').innerText()).slice(0, 1600), errors: errors.slice(-3), snapshot: await page.locator('body').ariaSnapshot() };
}
