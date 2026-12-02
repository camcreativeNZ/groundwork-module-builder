'use strict';
// The this-or-that screen (new for Your Voice, Your AI). Uses V2, which has one this-or-that screen (screen 3).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { build, validateModule } = require('../src');

const ROOT = path.resolve(__dirname, '..');
const V2 = fs.readFileSync(path.join(ROOT, 'modules', 'V2', 'module.yaml'), 'utf8');
let report, browser, url;

test.before(async function () {
  report = await build({ module: path.join(ROOT, 'modules', 'V2', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'V2') });
  assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
  url = 'file://' + path.join(report.webDir, 'index.html');
  browser = await chromium.launch();
});
test.after(async function () { if (browser) await browser.close(); });

async function openPairs() {
  const page = await browser.newPage();
  await page.goto(url);
  await page.click('#nextBtn'); await page.click('#nextBtn');
  return page;
}
const visible = '.tot-pair:not([hidden])';

test('shows one pair at a time, and choosing moves focus to the next pair', async function () {
  const page = await openPairs();
  assert.strictEqual(await page.locator(visible).count(), 1);
  assert.match(await page.textContent(visible + ' legend'), /Pair 1 of 8.*Words.*Which sounds more like you\?/);
  await page.locator(visible + ' .tot-option').nth(1).focus();
  await page.keyboard.press('Enter');
  assert.match(await page.textContent(visible + ' legend'), /Pair 2 of 8/);
  assert.strictEqual(await page.evaluate(function () { return document.activeElement.tagName; }), 'LEGEND');
  assert.match(await page.textContent('.tot-live'), /Pair 2 of 8/);
  await page.close();
});

test('Back returns to the last pair with the earlier choice still marked', async function () {
  const page = await openPairs();
  await page.locator(visible + ' .tot-option').nth(1).click();
  await page.click(visible + ' .tot-back');
  assert.match(await page.textContent(visible + ' legend'), /Pair 1 of 8/);
  assert.strictEqual(await page.locator(visible + ' .tot-option').nth(1).getAttribute('aria-pressed'), 'true');
  assert.strictEqual(await page.locator(visible + ' .tot-option').nth(0).getAttribute('aria-pressed'), 'false');
  await page.close();
});

test('after the last pair, the summary lists each choice under its part, and can be copied', async function () {
  const page = await browser.newPage();
  await page.goto(url);
  await page.evaluate(function () {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: function (t) { window.__copied = t; return Promise.resolve(); } } });
  });
  await page.click('#nextBtn'); await page.click('#nextBtn');
  for (let j = 0; j < 8; j++) await page.locator(visible + ' .tot-option').nth(j < 4 ? 0 : 1).click();
  assert.ok(await page.isVisible('.tot-result'));
  assert.strictEqual(await page.locator('.tot-pair:not([hidden])').count(), 0);
  const summary = await page.textContent('.tot-summary');
  assert.strictEqual(summary, [
    'Words:', '- I start with "Hi" and a first name.', '- I say thanks in a casual way.', '',
    'Rhythm:', '- I use short sentences, sometimes very short.', '- I keep messages short.', '',
    'Warmth:', '- I keep it straightforward, without jokes.', '- I apologise formally, often as "we".', '',
    'Shape:', '- I explain the reasons, then give the answer.', '- I sign off formally, with my full name.'
  ].join('\n'));
  await page.click('.tot-copy');
  await page.waitForTimeout(100);
  assert.match(await page.textContent('.tot-status'), /^Copied/);
  await page.close();
});

test('Start again clears every choice and goes back to the first pair', async function () {
  const page = await openPairs();
  for (let j = 0; j < 8; j++) await page.locator(visible + ' .tot-option').nth(0).click();
  await page.click('.tot-restart');
  assert.ok(await page.isHidden('.tot-result'));
  assert.match(await page.textContent(visible + ' legend'), /Pair 1 of 8/);
  assert.strictEqual(await page.locator('.tot-option[aria-pressed="true"]').count(), 0);
  await page.close();
});

test('a pair missing one side, or using an unknown part, is refused', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
  fs.symlinkSync(path.join(ROOT, 'modules', 'V2', 'assets'), path.join(dir, 'assets'));
  const file = path.join(dir, 'module.yaml');
  const errors = function (src) {
    fs.writeFileSync(file, src);
    return validateModule(file).problems.filter(function (p) { return p.level === 'error'; });
  };
  assert.deepStrictEqual(errors(V2), []);
  let e = errors(V2.replace('        that: { text: "Dear Sam,", summary: "I start with \\"Dear\\" and a name." }\n', ''));
  assert.match(e[0].message, /the field "that" is missing/);
  e = errors(V2.replace('      - part: shape\n        this: { text: "Cheers, Sam"', '      - part: tone\n        this: { text: "Cheers, Sam"'));
  assert.match(e[0].message, /"tone" isn't one of this module's parts/);
});
