'use strict';
// Checks a module file before anything is built, and explains each problem in plain English
// with the line to fix.
const path = require('path');
const { loadYaml } = require('./load');
const { check, list, custom } = require('./schema');
const templates = require('./templates');

function partsMap(parts) {
  const map = {};
  (Array.isArray(parts) ? parts : []).forEach(function (p, i) {
    if (p && typeof p.id === 'string') map[p.id] = { n: i + 1, label: p.label || p.id };
  });
  return map;
}

// The "tells check" (turn on with tells_check: true). Flags long dashes and well-known AI-sounding words
// in learner text. Words inside "quotation marks" are fine (they're examples), and so is the sample text
// learners are meant to pick apart: a scenario's AI reply, the "before" side of a before-and-after, and a
// spot-the-tells passage.
const TELL_WORDS = [
  /\bdelv(e|es|ed|ing)\b/i, /\bseamless(ly)?\b/i, /\bgame[- ]changer\b/i, /\btapestry\b/i, /\btestament to\b/i,
  /\bembark(s|ed|ing)? on\b/i, /\bunlock (the|your) (full )?potential\b/i, /\bin today's (fast-paced|busy|digital) world\b/i,
  /\brest assured\b/i, /\bhope this (email|message|note) finds you well\b/i, /\bempower(s|ed|ing)?\b/i, /\bin (summary|conclusion),/i
];
const SAMPLE_FIELDS = { 'scenario-hook': [['reply', 'text']], 'before-and-after': [['before', 'text']], 'spot-the-tells': [['passage'], ['spots', '*', 'text']],
  'chat-sim': [['start', '*', 'ai'], ['steps', '*', 'choices', '*', 'reply']] };
function isSample(template, rest) {
  return (SAMPLE_FIELDS[template] || []).some(function (f) {
    return f.length === rest.length && f.every(function (k, i) { return k === '*' || k === rest[i]; });
  });
}
function checkTells(m, y) {
  const visit = function (v, p, template) {
    if (typeof v === 'string') {
      if (isSample(template, p.slice(2))) return;
      if (/[\u2014\u2013]/.test(v)) y.error(p, 'this has a long dash (\u2014 or \u2013). This course teaches that lots of dashes sound like AI, so use a comma, full stop or brackets instead.');
      const outsideQuotes = v.replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, ' ');
      TELL_WORDS.forEach(function (re) {
        const hit = outsideQuotes.match(re);
        if (hit) y.error(p, '"' + hit[0] + '" is a well-known AI-sounding phrase. Reword it, or put it in "quotation marks" if it\'s an example.');
      });
      return;
    }
    if (Array.isArray(v)) v.forEach(function (x, i) { visit(x, p.concat(i), template); });
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { visit(v[k], p.concat(k), template); });
  };
  (Array.isArray(m.screens) ? m.screens : []).forEach(function (s, i) { if (s) visit(s, ['screens', i], s.template); });
  ['title'].forEach(function (k) { if (typeof m[k] === 'string') visit(m[k], [k], null); });
}

function validateModule(file) {
  const y = loadYaml(file);
  if (!y.data) return { file, problems: y.problems, ok: false };
  const m = y.data;
  const ctx = { error: y.error, warn: y.warn, parts: partsMap(m.parts), moduleDir: path.dirname(file), label: 'module', module: m };

  const screen = custom(function (s, p, c) {
    if (!s || typeof s !== 'object') { c.error(p, 'each screen should be a group of fields starting with "template:".'); return; }
    const t = templates.byName[s.template];
    if (!t) {
      c.error(s.template ? p.concat('template') : p, (s.template ? 'the template "' + s.template + '" doesn\'t exist.' : 'the "template:" line is missing.') +
        ' Templates you can use: ' + templates.list.map(function (x) { return x.name; }).join(', ') + '.');
      return;
    }
    const schema = Object.assign({ template: 'text' }, t.schema);
    const prev = c.label; c.label = t.name + ' screen';
    check(schema, s, p, c);
    if (t.check) t.check(s, p, c);
    c.label = prev;
  });

  check({
    id: custom(function (v, p, c) { if (typeof v !== 'string' || !/^[A-Za-z0-9-]+$/.test(v)) c.error(p, 'the module id should be short letters and numbers, like F3.'); }),
    title: 'text', level: 'text', 'version?': 'int', 'minutes?': 'int', 'language?': 'text', 'pass_mark?': 'int',
    'parts?': list({ id: 'text', label: 'text' }, { min: 1, max: 4 }),
    // For courses that aren't about one product: how to name the AI tool, and where (if anywhere) "Open" links go.
    'tool?': { name: 'text', 'reply_label?': 'text', 'open_url?': 'url', 'open_label?': 'text' },
    // Courses that teach people to spot AI-sounding writing must not use it themselves.
    'tells_check?': 'bool',
    screens: list(screen, { min: 1 })
  }, m, [], ctx);
  if (m.tells_check === true) checkTells(m, y);

  // Rules that look across the whole module.
  if (Array.isArray(m.parts)) {
    const seen = {};
    m.parts.forEach(function (p, i) { if (p && seen[p.id]) y.error(['parts', i, 'id'], 'the part id "' + p.id + '" is used twice.'); if (p) seen[p.id] = true; });
  }
  const screens = Array.isArray(m.screens) ? m.screens : [];
  const checks = [];
  screens.forEach(function (s, i) { if (s && s.template === 'knowledge-check') checks.push(i); });
  if (checks.length > 1) y.error(['screens', checks[1]], 'a module can have only one knowledge-check screen, because the LMS records one score.');
  if (checks.length) {
    const qs = screens[checks[0]].questions;
    const total = Array.isArray(qs) ? qs.length : 0;
    if (m.pass_mark == null) y.error([], 'this module has a knowledge check, so it needs "pass_mark:" (how many questions the learner must get right).');
    else if (total && (m.pass_mark < 1 || m.pass_mark > total)) y.error(['pass_mark'], 'the pass mark is ' + m.pass_mark + ' but there are ' + total + ' questions.');
    else if (total && m.pass_mark / total < 0.8) y.warn(['pass_mark'], m.pass_mark + ' out of ' + total + ' is below the house standard of 80%.');
  } else if (m.pass_mark != null) {
    y.warn(['pass_mark'], 'there\'s a pass mark but no knowledge-check screen, so it won\'t be used.');
  }
  const last = screens[screens.length - 1];
  if (last && last.template && last.template !== 'take-away' && last.template !== 'certificate') y.warn(['screens', screens.length - 1], 'modules usually end with a take-away screen, which shows the completion message.');

  // Name screens the way the learner sees them (a step-builder makes several screens).
  let shown = 1;
  const names = screens.map(function (s) {
    const count = s && s.template === 'step-builder' && Array.isArray(s.steps) ? s.steps.length : 1;
    const name = (count > 1 ? 'screens ' + shown + '–' + (shown + count - 1) : 'screen ' + shown) + (s && s.template ? ', ' + s.template : '');
    shown += count;
    return name;
  });
  y.problems.forEach(function (p) {
    if (p.path && p.path[0] === 'screens' && typeof p.path[1] === 'number' && names[p.path[1]]) {
      p.where = p.where.replace(/^screen \d+/, names[p.path[1]]);
    }
  });

  const errors = y.problems.filter(function (p) { return p.level === 'error'; });
  return { file, module: m, parts: ctx.parts, problems: y.problems, ok: errors.length === 0 };
}

module.exports = { validateModule, partsMap };
