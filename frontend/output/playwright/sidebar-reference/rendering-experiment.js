async (page) => {
  const rail = page.getByRole('complementary');
  const selector = 'aside span:not(:has(*))';
  const baseline = await rail.locator('nav a span span').first().evaluate(node => {
    const style = getComputedStyle(node);
    return { font: style.font, opacity: style.opacity, top: style.top, transform: style.transform, color: style.color };
  });
  for (const [name, declaration] of [
    ['layer', 'transform:translateZ(0)'],
    ['opacity', 'opacity:0.99!important'],
    ['filter', 'filter:opacity(1)'],
  ]) {
    const style = await page.addStyleTag({ content: `${selector}{${declaration}}` });
    await rail.screenshot({ path: `output/playwright/sidebar-reference/experiment-${name}.png`, scale: 'css' });
    await style.evaluate(node => node.remove());
  }
  await page.evaluate(() => {
    const selector = 'aside nav a span span, aside a[href="/profile"] > span:nth-child(2) > span';
    window.sidebarInkBackup = [...document.querySelectorAll(selector)].map(node => ({ node, className: node.className, style: node.getAttribute('style') }));
    for (const { node } of window.sidebarInkBackup) {
      node.style.setProperty('--ink', getComputedStyle(node).color);
      node.classList.add('stak-ink');
    }
  });
  await rail.screenshot({ path: 'output/playwright/sidebar-reference/experiment-ink.png', scale: 'css' });
  await page.evaluate(() => {
    for (const { node, className, style } of window.sidebarInkBackup) {
      node.className = className;
      if (style === null) node.removeAttribute('style'); else node.setAttribute('style', style);
    }
    delete window.sidebarInkBackup;
  });
  return baseline;
}
