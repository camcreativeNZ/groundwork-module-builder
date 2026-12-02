'use strict';
// The spot-the-tells screen (new for Your Voice, Your AI) and the tells check that goes with it.
// Uses V1, which has one spot-the-tells screen (screen 2) and tells_check turned on.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { build, validateModule } = require('../src');

const ROOT = path.resolve(__dirname, '..');
const V1 = fs.readFileSync(path.join(ROOT, 'modules', 'V1', 'module.yaml'), 'utf8');
let report, browser, url;

function tryModule(edit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
  fs.symlinkSync(path.join(ROOT, 'modules', 'V1', 'assets'), path.join(dir, 'assets'));
  const file = path.join(dir, 'module.yaml');
  fs.writeFileSync(file, edit(V1));
  return validateModule(file);
}
function errors(v) { return v.problems.filter(function (p) { return p.level === 'error'; }); }

test.before(async function () {
  report = await build({ module: path.join(ROOT, 'modules', 'V1', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'V1') });
  assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
  url = 'file://' + path.join(report.webDir, 'index.html');
  browser = await chromium.launch();
});
test.after(async function () { if (browser) await browser.close(); });

async function openGame() {
  const page = await browser.newPage();
  await page.goto(url);
  await page.click('#nextBtn');
  return page;
}

test('every phrase is a real button, and the count starts at zero', async function () {
  const page = await openGame();
  assert.strictEqual(await page.locator('.screen:not([hidden]) .spot').count(), 11);
  assert.strictEqual(await page.locator('.screen:not([hidden]) button.spot[aria-pressed="false"]').count(), 11);
  assert.strictEqual(await page.textContent('.spot-count'), '0 of 8 tells found');
  assert.ok(await page.isHidden('.spot-done'));
  assert.ok(await page.isHidden('.spot-show'));
  await page.close();
});

test('a tell and a fine phrase each get a word label, a list entry and a spoken message', async function () {
  const page = await openGame();
  const spots = page.locator('.screen:not([hidden]) .spot');
  await spots.nth(1).focus(); await page.keyboard.press('Enter');      // "I hope this message finds you well!" (a tell)
  assert.strictEqual(await spots.nth(1).getAttribute('aria-pressed'), 'true');
  assert.strictEqual(await spots.nth(1).locator('.spot-badge').textContent(), 'Tell');
  assert.match(await page.textContent('.spot-live'), /^Tell\. A stock opener.*1 of 8 found\.$/);
  await spots.nth(0).click();                                         // "Hi team," (fine)
  assert.strictEqual(await spots.nth(0).locator('.spot-badge').textContent(), 'Fine');
  assert.match(await page.textContent('.spot-live'), /^This one is fine\./);
  assert.strictEqual(await page.textContent('.spot-count'), '1 of 8 tells found');
  const items = page.locator('.spot-item');
  assert.strictEqual(await items.count(), 2);
  assert.match(await items.nth(0).textContent(), /^Tell: “I hope this message finds you well!”A stock opener/);
  assert.match(await items.nth(1).textContent(), /^Fine: “Hi team”Normal and friendly/);
  // Selecting the same phrase again doesn't count it twice.
  await spots.nth(1).click();
  assert.strictEqual(await page.textContent('.spot-count'), '1 of 8 tells found');
  assert.strictEqual(await items.count(), 2);
  await page.close();
});

test('finding enough tells shows the done message with the score', async function () {
  const page = await openGame();
  const spots = page.locator('.screen:not([hidden]) .spot');
  for (const i of [1, 2, 3, 4, 5]) await spots.nth(i).click();
  assert.ok(await page.isHidden('.spot-done'));
  await spots.nth(6).click();                                         // the sixth tell (find: 6)
  assert.ok(await page.isVisible('.spot-done'));
  assert.match(await page.textContent('.spot-done'), /^You found 6 of 8\./);
  await spots.nth(7).click();
  assert.match(await page.textContent('.spot-done'), /^You found 7 of 8\./);
  assert.ok(await page.isVisible('.spot-show'));
  await page.close();
});

test('after three tries the learner can see the ones they missed', async function () {
  const page = await openGame();
  const spots = page.locator('.screen:not([hidden]) .spot');
  for (const i of [0, 9]) await spots.nth(i).click();                 // two fine phrases
  assert.ok(await page.isHidden('.spot-show'));
  await spots.nth(10).click();                                        // a third try
  assert.ok(await page.isVisible('.spot-show'));
  await page.click('.spot-show');
  assert.strictEqual(await page.locator('.spot.missed').count(), 8);
  assert.strictEqual(await page.locator('.spot.missed .spot-badge').first().textContent(), 'Missed');
  assert.ok(await page.isVisible('.spot-done'));
  assert.match(await page.textContent('.spot-done'), /^You found 0 of 8\./);
  assert.ok(await page.isHidden('.spot-show'));
  assert.strictEqual(await page.evaluate(function () { return document.activeElement.className; }), 'spot-done result pass');
  await page.close();
});

test('V1 is valid', function () {
  assert.deepStrictEqual(errors(tryModule(function (s) { return s; })), []);
});

test('a spot that doesn\'t match its {phrase} is refused', function () {
  const v = tryModule(function (s) { return s.replace('      - text: In today\'s fast-paced world\n', '      - text: In today\'s busy world\n'); });
  assert.match(errors(v)[0].message, /spot 3 should match the 3rd \{phrase\} in the passage, which is "In today's fast-paced world"/);
});

test('a missing spot is refused', function () {
  const v = tryModule(function (s) {
    return s.replace('      - text: Warm regards,\n        tell: false\n        feedback: That\'s just Marisol signing off.\n', '');
  });
  assert.match(errors(v)[0].message, /the passage has 11 \{phrases\} in curly brackets, but there are 10 spots listed/);
});

test('"find" can\'t be more than the number of tells', function () {
  const v = tryModule(function (s) { return s.replace('    find: 6\n', '    find: 9\n'); });
  assert.match(errors(v)[0].message, /"find" is 9 but there are 8 tells to find/);
});

test('the tells check refuses long dashes and AI words in learner text, but not in samples or quotes', function () {
  let v = tryModule(function (s) { return s.replace('Marisol is an operations manager.', 'Marisol is an operations manager — and busy.'); });
  assert.strictEqual(errors(v).length, 1);
  assert.match(errors(v)[0].message, /has a long dash/);
  assert.match(errors(v)[0].where, /screen 1, scenario-hook › story/);

  v = tryModule(function (s) { return s.replace('Compare the two, then show what changed.', 'Let\'s delve into the two versions.'); });
  assert.match(errors(v)[0].message, /"delve" is a well-known AI-sounding phrase/);

  // The same words inside "quotation marks" are examples, so they're fine.
  v = tryModule(function (s) { return s.replace('Compare the two, then show what changed.', 'Notice how "delve" has gone.'); });
  assert.deepStrictEqual(errors(v), []);

  // Turning the check off lets them through.
  v = tryModule(function (s) { return s.replace('tells_check: true', 'tells_check: false').replace('Marisol is an operations manager.', 'Marisol — an operations manager.'); });
  assert.deepStrictEqual(errors(v), []);
});
