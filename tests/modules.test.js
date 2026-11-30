'use strict';
// Builds every module in modules/ and runs the full automatic QA on each.
// A module only passes if every QA check passes (tracking, interactions, accessibility, phone layout).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { build } = require('../src');
const { runQa } = require('../src/qa');

const ROOT = path.resolve(__dirname, '..');
function list(dir) {
  return fs.readdirSync(path.join(ROOT, dir)).filter(function (d) { return fs.existsSync(path.join(ROOT, dir, d, 'module.yaml')); })
    .map(function (d) { return { id: d, file: path.join(ROOT, dir, d, 'module.yaml') }; });
}
// Every real module, plus a sampler that uses every template.
const modules = list('modules').concat(list('tests/fixtures'));

for (const { id, file } of modules) {
  test(id + ' builds and passes QA', async function () {
    const report = await build({ module: file, out: path.join(ROOT, 'tests', 'output', id) });
    assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
    assert.deepStrictEqual(report.problems.filter(function (p) { return p.level === 'warning'; }), []);
    const qa = await runQa(report);
    assert.deepStrictEqual(qa.checks.filter(function (c) { return !c.ok; }), []);
    fs.readdirSync(path.join(report.webDir, 'assets')).filter(function (f) { return /\.pdf$/.test(f); }).forEach(function (f) {
      const pdf = fs.readFileSync(path.join(report.webDir, 'assets', f)).toString('latin1');
      assert.strictEqual((pdf.match(/\/Type\s*\/Page[^s]/g) || []).length, 1, f + ' should be one page');
    });
  });
}

test('a step-builder reply can show an accessible image', async function () {
  const report = await build({ module: path.join(ROOT, 'tests', 'fixtures', 'sample', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'sample-image') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  const fig = html.match(/<figure class="reply-figure">([\s\S]*?)<\/figure>/);
  assert.ok(fig, 'reply figure is rendered');
  assert.match(fig[1], /role="img" aria-labelledby="rimg\d+"/);
  assert.match(fig[1], /<title id="rimg\d+">A small bar chart<\/title>/);
});

test('a tool-neutral module names "your AI tool" and never links to one product', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'W1', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'W1-tool') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /claude\.ai|Claude/);
  assert.match(html, /AI assistant(&#39;|')s reply/);
  assert.match(html, /data-copied="Copied\. Paste it into your AI tool\."/);
});

test('a try-it screen can set its own copied message', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'W8', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'W8-copied') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.match(html, /data-copied="Copied\. Paste it at the end of your work\."/);
  assert.doesNotMatch(html, /claude\.ai|Claude/);
});

test('a take-away "next" with a blank line makes two paragraphs', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'S3', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'S3-next') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.match(html, /<p class="next"><strong>Remember:<\/strong>[^<]*<\/p>\s*<p class="next"><strong>Next module:<\/strong>/);
});

test('a Claude module keeps its Claude link and labels', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'F3', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'F3-tool') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.match(html, /href="https:\/\/claude\.ai\/new"/);
  assert.match(html, /data-copied="Copied\. Paste it into Claude\."/);
});

test('downloaded job aids are named after their module', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'W1', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'W1-names') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.match(html, /download="Groundwork-W1-What-AI-is-and-what-it-is-not-AI-task-card-A4\.pdf"/);
  assert.match(html, /download="Groundwork-W1-What-AI-is-and-what-it-is-not-AI-task-card-Letter\.pdf"/);
});

test('match questions mix up the order of the words, so none sits beside its own line', async function () {
  const report = await build({ module: path.join(ROOT, 'modules', 'G1', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'G1-match') });
  assert.ok(report.ok);
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  const chips = [...html.matchAll(/class="chip"[^>]*data-part="([^"]*)"/g)].map(function (m) { return m[1]; });
  const lines = [...html.matchAll(/class="slot" data-correct="([^"]*)"/g)].map(function (m) { return m[1]; });
  assert.deepStrictEqual(chips.slice().sort(), ['List', 'Pilot', 'Score']);
  lines.forEach(function (answer, i) { assert.notStrictEqual(chips[i], answer, 'word ' + (i + 1) + ' sits beside its own line'); });
});

test('a job aid can give its "all together" box its own label, with one paragraph per blank line', function () {
  const { cardHtml } = require('../src/jobaid');
  const YAML = require('yaml');
  const m = YAML.parse(fs.readFileSync(path.join(ROOT, 'modules', 'B4', 'module.yaml'), 'utf8'));
  const s = m.screens.find(function (x) { return x.template === 'take-away'; });
  const dir = path.join(ROOT, 'themes', 'groundwork');
  const theme = { dir, data: YAML.parse(fs.readFileSync(path.join(dir, 'theme.yaml'), 'utf8')) };
  const parts = {};
  m.parts.forEach(function (p, i) { parts[p.id] = { n: i + 1, label: p.label }; });
  const html = cardHtml(m, s, theme, parts);
  assert.match(html, /<p class="t">Starter prompts:<\/p>/);
  assert.doesNotMatch(html, /All together:/);
  assert.strictEqual((html.match(/<div class="together">[\s\S]*?<\/div>/)[0].match(/<p>/g) || []).length, 3);
});

test('code shows as code: inline, in content and in replies, with a Copy button that works by keyboard', async function () {
  const report = await build({ module: path.join(ROOT, 'tests', 'fixtures', 'sample', 'module.yaml'), out: path.join(ROOT, 'tests', 'output', 'sample-code') });
  assert.ok(report.ok, JSON.stringify(report.problems, null, 2));
  const html = fs.readFileSync(path.join(report.webDir, 'index.html'), 'utf8');
  assert.match(html, /Run <code>npm test<\/code> before you <strong>commit<\/strong>/);
  assert.match(html, /Add <code>max_tokens<\/code>/);
  assert.match(html, /<figcaption class="label">JSON<\/figcaption>/);
  assert.match(html, /<figcaption class="label">Python<\/figcaption><pre tabindex="0"><code>import anthropic&#10;&#10;client = anthropic.Anthropic\(\)<\/code><\/pre>/);
  assert.match(html, /<p>After the code\.<\/p>/);
  assert.match(html, /aria-label="Copy Python code"/);

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto('file://' + path.join(report.webDir, 'index.html'));
    const box = page.locator('.code-block').filter({ hasText: 'import anthropic' });
    await box.locator('.code-copy').evaluate(function (b) { b.closest('.screen').hidden = false; b.closest('.screen').style.display = 'block'; });
    await box.locator('.code-copy').focus();
    await page.keyboard.press('Enter');
    await assert.doesNotReject(box.locator('.code-copy-status').filter({ hasText: /Copied\.|Copy didn't work/ }).waitFor({ timeout: 3000 }));
  } finally { await browser.close(); }
});
