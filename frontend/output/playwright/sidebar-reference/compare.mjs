import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

const require = createRequire('C:/Users/Emmanuel Enenta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/package.json');
const sharp = require('sharp');
const { PNG } = require('pngjs');
const { default: pixelmatch } = await import(pathToFileURL(require.resolve('pixelmatch')));
const output = 'output/playwright/sidebar-reference';
const composites = [];
const results = [];
const groups = [{ name: 'open', width: 216, x: 20 }, { name: 'closed', width: 72, x: 718 }];

for (const { name, width, x } of groups) {
  const read = async source => PNG.sync.read(await sharp(`${output}/${source}-${name}.png`).ensureAlpha().png().toBuffer());
  const figma = await read('figma');
  const browser = await read('browser');
  if (figma.width !== width || browser.width !== width || figma.height !== 1024 || browser.height !== 1024) throw new Error(`Unexpected ${name} dimensions`);
  const diff = new PNG({ width, height: 1024 });
  const pixels = width * 1024;
  let changed = 0;
  let totalDelta = 0;
  const bands = { header: 0, navigation: 0, middle: 0, account: 0 };
  for (let i = 0; i < figma.data.length; i += 4) {
    const delta = [0, 1, 2, 3].reduce((sum, c) => sum + Math.abs(figma.data[i + c] - browser.data[i + c]), 0);
    totalDelta += delta;
    if (delta) {
      changed++;
      const y = Math.floor(i / 4 / width);
      bands[y < 92 ? 'header' : y < 324 ? 'navigation' : y < 923 ? 'middle' : 'account']++;
    }
  }
  const significant = pixelmatch(figma.data, browser.data, diff.data, width, 1024, { threshold: 0.1, includeAA: false });
  await writeFile(`${output}/diff-${name}.png`, PNG.sync.write(diff));
  results.push({ state: name, width, height: 1024, exactChangedPixels: changed, exactChangedPercent: changed / pixels * 100, significantChangedPixels: significant, significantChangedPercent: significant / pixels * 100, meanAbsoluteChannelDelta: totalDelta / (pixels * 4), bands });
  for (const [index, source] of ['figma', 'browser', 'diff'].entries()) composites.push({ input: `${output}/${source}-${name}.png`, left: x + index * (width + 12), top: 62 });
}

const labels = `<svg width="978" height="1106" xmlns="http://www.w3.org/2000/svg"><rect width="978" height="1106" fill="#eeeeee"/><g font-family="Arial,sans-serif" fill="#111" font-size="13"><text x="20" y="20">OPEN — 216 × 1024</text><text x="20" y="46">Figma</text><text x="248" y="46">Browser</text><text x="476" y="46">Difference</text><text x="718" y="20">CLOSED — 72 × 1024</text><text x="718" y="46">Figma</text><text x="802" y="46">Browser</text><text x="886" y="46">Diff</text></g></svg>`;
await sharp(Buffer.from(labels)).composite(composites).png().toFile(`${output}/comparison.png`);
await writeFile(`${output}/comparison.json`, JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
