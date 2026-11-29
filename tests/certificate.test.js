'use strict';
// The certificate screen: locked until the learner passes, then shows their name (from the LMS, or typed),
// the course, date and best score, and prints only the certificate.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { chromium } = require('playwright');
const { build } = require('../src');
const { mockLms } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
let report, browser, url;

test.before(async function () {
  report = await build({ module: path.join(ROOT, 'tests', 'fixtures', 'sample', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'sample-cert') });
  assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
  url = 'file://' + path.join(report.webDir, 'index.html');
  browser = await chromium.launch();
});
test.after(async function () { if (browser) await browser.close(); });

async function open(state) {
  const page = await browser.newPage();
  if (state) await page.addInitScript(mockLms(), state);
  await page.goto(url);
  return page;
}
async function goToLast(page) { while (await page.isVisible('#nextBtn')) await page.click('#nextBtn'); }

test('stays locked until the quiz is passed, then shows the LMS name, course and score', async function () {
  const page = await open({ 'cmi.learner_name': 'Rivera, Sam' });
  await goToLast(page);
  assert.match(await page.textContent('.cert-locked'), /unlocks when you pass the questions on screen 7/);
  assert.ok(await page.isHidden('.cert-ready'));

  await page.click('#prevBtn'); await page.click('#prevBtn');   // back to the knowledge check
  await page.check('input[name=q1][value=b]');
  for (const part of ['Alpha', 'Beta']) { await page.click('.chip[data-part=' + part + ']'); await page.click('.slot[data-correct=' + part + ']'); }
  await page.click('#submitQuiz');
  await goToLast(page);

  assert.ok(await page.isHidden('.cert-locked'));
  assert.ok(await page.isVisible('.cert'));
  assert.strictEqual(await page.inputValue('.cert-name-input'), 'Sam Rivera');
  assert.strictEqual(await page.textContent('.cert-name'), 'Sam Rivera');
  assert.strictEqual(await page.textContent('.cert-course'), 'Test');
  assert.strictEqual(await page.textContent('.cert-score'), '2 out of 2');
  assert.match(await page.textContent('.cert-date'), /\d{4}/);
  await page.close();
});

test('without an LMS the learner types their name, and printing shows only the certificate', async function () {
  const page = await open();
  await page.evaluate(function () { window.__printed = 0; window.print = function () { window.__printed++; }; });
  await goToLast(page);
  await page.click('#prevBtn'); await page.click('#prevBtn');
  await page.check('input[name=q1][value=b]');
  for (const part of ['Alpha', 'Beta']) { await page.click('.chip[data-part=' + part + ']'); await page.click('.slot[data-correct=' + part + ']'); }
  await page.click('#submitQuiz');
  await goToLast(page);

  await page.click('.cert-print');
  assert.match(await page.textContent('.cert-help'), /Type your name first/);
  assert.strictEqual(await page.evaluate(function () { return window.__printed; }), 0);

  await page.fill('.cert-name-input', 'Alex Chen');
  assert.strictEqual(await page.textContent('.cert-name'), 'Alex Chen');
  await page.click('.cert-print');
  assert.strictEqual(await page.evaluate(function () { return window.__printed; }), 1);

  await page.emulateMedia({ media: 'print' });
  for (const sel of ['.topbar', '.navbar', '.cert-name-field', '.cert-print', '.screen:not([hidden]) > h2']) {
    assert.ok(await page.isHidden(sel), sel + ' should not print');
  }
  assert.ok(await page.isVisible('.cert'));
  await page.close();
});

test('the download button saves a one-page PDF named after the module and learner', async function () {
  const page = await browser.newPage({ acceptDownloads: true });
  await page.goto(url);
  await goToLast(page);
  await page.click('#prevBtn'); await page.click('#prevBtn');
  await page.check('input[name=q1][value=b]');
  for (const part of ['Alpha', 'Beta']) { await page.click('.chip[data-part=' + part + ']'); await page.click('.slot[data-correct=' + part + ']'); }
  await page.click('#submitQuiz');
  await goToLast(page);

  await page.click('.cert-save');
  assert.match(await page.textContent('.cert-help'), /Type your name first/);

  await page.fill('.cert-name-input', 'Mere Tāwhiri');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('.cert-save')]);
  assert.match(download.suggestedFilename(), /^Groundwork-.+-Certificate-Mere-Tawhiri\.pdf$/);
  const fs = require('fs');
  const bytes = fs.readFileSync(await download.path());
  assert.strictEqual(bytes.slice(0, 5).toString(), '%PDF-');
  assert.match(bytes.slice(-6).toString(), /%%EOF/);
  assert.ok(bytes.length > 20000, 'the PDF should hold the certificate image');
  assert.match(await page.textContent('.cert-help'), /saved as Groundwork-/);
  await page.close();
});
