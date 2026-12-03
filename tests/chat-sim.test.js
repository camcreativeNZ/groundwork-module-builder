'use strict';
// The chat simulation screen (new for Your Voice, Your AI). Uses V3, which has one chat simulation (screen 3).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { build, validateModule } = require('../src');

const ROOT = path.resolve(__dirname, '..');
const V3 = fs.readFileSync(path.join(ROOT, 'modules', 'V3', 'module.yaml'), 'utf8');
let report, browser, url;

test.before(async function () {
  report = await build({ module: path.join(ROOT, 'modules', 'V3', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'V3') });
  assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
  url = 'file://' + path.join(report.webDir, 'index.html');
  browser = await chromium.launch();
});
test.after(async function () { if (browser) await browser.close(); });

async function openChat() {
  const page = await browser.newPage();
  await page.goto(url);
  await page.click('#nextBtn'); await page.click('#nextBtn');
  return page;
}
const step = '.chat-step:not([hidden])';

test('the chat starts with the opening messages and the first step', async function () {
  const page = await openChat();
  assert.strictEqual(await page.locator('.chat-log > .msg').count(), 2);
  assert.match(await page.textContent('.chat-log > .msg.me'), /^Maeve\s*Write a thank-you email/);
  assert.match(await page.textContent('.chat-log > .msg.ai'), /^AI assistant\s*Dear Valued Supporter/);
  assert.strictEqual(await page.locator(step).count(), 1);
  assert.match(await page.textContent(step + ' legend'), /Step 1 of 3.*What should Maeve send next\?/);
  assert.ok(await page.isHidden('.chat-done'));
  await page.close();
});

test('a weaker choice shows its reply and a coach note, and the learner can choose again', async function () {
  const page = await openChat();
  const weak = page.locator(step + ' .chat-choice').nth(0);
  await weak.focus(); await page.keyboard.press('Enter');
  assert.ok(await page.isVisible(step + ' .chat-try'));
  assert.match(await page.textContent(step + ' .chat-try'), /If Maeve sent that:.*Make it more personal\..*heartfelt generosity.*Vague asks get vague changes/s);
  assert.strictEqual(await page.evaluate(function () { return document.activeElement.className; }), 'chat-try');
  assert.match(await weak.textContent(), /\(tried\)$/);
  assert.strictEqual(await page.locator('.chat-turn').count(), 0);
  await page.click(step + ' .chat-again');
  assert.ok(await page.isHidden('.chat-step:not([hidden]) .chat-try'));
  assert.strictEqual(await page.evaluate(function () { return document.activeElement.tagName; }), 'LEGEND');
  await page.close();
});

test('the best choice adds the message, reply and coach note to the chat and moves on', async function () {
  const page = await openChat();
  await page.locator(step + ' .chat-choice').nth(1).click();
  await page.locator(step + ' .chat-choice[data-best="yes"]').click();
  assert.strictEqual(await page.locator('.chat-turn').count(), 1);
  assert.ok(await page.isHidden('.chat-try'));
  assert.match(await page.textContent('.chat-turn'), /Follow these rules.*Hi there.*Coach.*rules fixed the words/s);
  assert.strictEqual(await page.evaluate(function () { return document.activeElement.className; }), 'chat-turn');
  assert.match(await page.textContent(step + ' legend'), /Step 2 of 3/);
  assert.match(await page.textContent('.chat-live'), /Step 2 of 3/);
  await page.close();
});

test('finishing every step shows the done message, and Start again clears the chat', async function () {
  const page = await openChat();
  for (let j = 0; j < 3; j++) await page.locator(step + ' .chat-choice[data-best="yes"]').click();
  assert.strictEqual(await page.locator('.chat-turn').count(), 3);
  assert.strictEqual(await page.locator(step).count(), 0);
  assert.ok(await page.isVisible('.chat-done'));
  assert.match(await page.textContent('.chat-turn >> nth=2'), /Hi Mrs Alvarez/);
  await page.click('.chat-restart');
  assert.strictEqual(await page.locator('.chat-turn').count(), 0);
  assert.ok(await page.isHidden('.chat-done'));
  assert.match(await page.textContent(step + ' legend'), /Step 1 of 3/);
  assert.strictEqual(await page.locator('.chat-choice.tried').count(), 0);
  await page.close();
});

test('each step needs exactly one best choice, and opening messages are "me" or "ai"', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
  fs.symlinkSync(path.join(ROOT, 'modules', 'V3', 'assets'), path.join(dir, 'assets'));
  const file = path.join(dir, 'module.yaml');
  const errors = function (src) {
    fs.writeFileSync(file, src);
    return validateModule(file).problems.filter(function (p) { return p.level === 'error'; });
  };
  assert.deepStrictEqual(errors(V3), []);
  let e = errors(V3.replace(/\n            best: true\n      - question: Nearly there/, '\n      - question: Nearly there'));
  assert.match(e[0].message, /step 2 needs exactly one choice with "best: true" \(it has 0\)/);
  e = errors(V3.replace('      - me: Write a thank-you email', '      - me: Hello\n        ai: Hi\n      - me: Write a thank-you email'));
  assert.match(e[0].message, /either "me:" \(the character\) or "ai:"/);
});

test('the tells check skips the AI replies in a chat, but not the coach notes', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
  fs.symlinkSync(path.join(ROOT, 'modules', 'V3', 'assets'), path.join(dir, 'assets'));
  const file = path.join(dir, 'module.yaml');
  fs.writeFileSync(file, V3.replace('note: Shorter, but still nobody\'s voice.', 'note: Shorter, but still nobody\'s voice. Let\'s delve deeper.'));
  const e = validateModule(file).problems.filter(function (p) { return p.level === 'error'; });
  assert.strictEqual(e.length, 1);
  assert.match(e[0].message, /"delve" is a well-known AI-sounding phrase/);
});
