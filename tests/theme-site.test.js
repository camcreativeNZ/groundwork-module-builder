'use strict';
// The website theme's extra colours (site:) load, pass WCAG AA contrast, and become --site-* settings.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadTheme, themeCss } = require('../src/theme');

const WEB = path.join(__dirname, '..', 'themes', 'groundwork-web');

test('website theme loads with no problems and every site colour pair passes AA', function () {
  const t = loadTheme(WEB);
  assert.deepStrictEqual(t.problems.filter(function (p) { return p.level === 'error'; }), []);
  const site = t.contrast.filter(function (c) { return /^site /.test(c.mode); });
  assert.ok(site.length > 20, 'site colour pairs are checked');
  assert.ok(site.every(function (c) { return c.ok; }));
  assert.ok(site.some(function (c) { return c.fg === 'tile-ink' && c.bg === 'tile-3'; }), 'tile text is checked on every tile');
});

test('site colours become --site-* settings for light and dark', function () {
  const css = themeCss(loadTheme(WEB));
  assert.match(css, /:root \{ --site-btn: #0b2545;/);
  assert.match(css, /:root\[data-theme="dark"\] \{ --site-btn: #e8edf5;/);
});

test('a site colour with poor contrast is an error', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gw-theme-'));
  fs.cpSync(WEB, dir, { recursive: true });
  const file = path.join(dir, 'theme.yaml');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('cta-ink: "#0b2545"', 'cta-ink: "#f0e0d0"'));
  const t = loadTheme(dir);
  assert.ok(t.problems.some(function (p) { return p.level === 'error' && /cta-ink on cta/.test(p.message); }));
});

test('the module house theme has no site colours and still loads', function () {
  const t = loadTheme(path.join(__dirname, '..', 'themes', 'groundwork'));
  assert.deepStrictEqual(t.problems.filter(function (p) { return p.level === 'error'; }), []);
  assert.doesNotMatch(themeCss(t), /--site-/);
});
