'use strict';
// "Spot the tells": a passage (an email, post or message) where some phrases are buttons. The learner
// selects the ones they think are a problem and gets feedback straight away. Phrases that are fine
// say so too, so guessing everything doesn't work. Everything is a real button, so it works by keyboard
// and screen reader, and found phrases get a word label as well as a colour.
//
// In the passage, put {curly brackets} around each phrase the learner can select. Then list the
// phrases under "spots:" in the same order, with "tell: true" (a problem) or "tell: false" (fine).
const S = require('./shared');
const { esc, inline } = S;
const { check, custom, list } = require('../schema');
const { words } = require('../text');

const BRACES = /\{([^{}\n]+)\}/g;

function braced(passage) {
  const found = [];
  String(passage || '').replace(BRACES, function (m, t) { found.push(t.trim()); return m; });
  return found;
}
function plain(s) { return String(s).replace(/\*\*|==|`/g, '').replace(/\s+/g, ' ').trim(); }
function tellCount(s) { return (s.spots || []).filter(function (x) { return x && x.tell; }).length; }

const spot = { text: 'text', tell: 'bool', feedback: 'md' };

// Turns the passage into paragraphs and bullet lists, with each {phrase} as a button.
function renderPassage(s, n) {
  let i = 0;
  const button = function (m, t) {
    const sp = s.spots[i];
    const id = 'spot' + n + '-' + (i++);
    return '<button type="button" class="spot" id="' + id + '" aria-pressed="false" data-tell="' + (sp.tell ? 'yes' : 'no') + '"' +
      ' data-fb="' + esc(inline(sp.feedback)) + '" data-name="' + esc(plain(sp.text)) + '">' + t.trim() +
      '<span class="spot-badge" hidden></span></button>';
  };
  // Formatting first (so **bold** inside a phrase still works), then the buttons.
  const line = function (l) { return inline(l).replace(BRACES, button); };
  return String(s.passage).trim().split(/\n\s*\n/).map(function (chunk) {
    const lines = chunk.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length && lines.every(function (l) { return /^[-•]\s/.test(l); })) {
      return '<ul>' + lines.map(function (l) { return '<li>' + line(l.replace(/^[-•]\s+/, '')) + '</li>'; }).join('') + '</ul>';
    }
    return '<p>' + lines.map(line).join('<br>') + '</p>';
  }).join('\n      ');
}

module.exports = {
  name: 'spot-the-tells',
  summary: 'A passage with selectable phrases. The learner finds the problem ones (such as AI-sounding phrases) and gets feedback on each.',
  screens: 1,
  schema: {
    title: 'text', 'menu_title?': 'text', 'intro?': 'md',
    'label?': 'text',
    passage: 'md',
    spots: list(spot, { min: 2, max: 16 }),
    'find?': 'int',
    'item_word?': 'text',
    'done_message?': 'md',
    'tip?': 'md'
  },
  check: function (s, p, ctx) {
    if (typeof s.passage !== 'string' || !Array.isArray(s.spots)) return;
    const inPassage = braced(s.passage);
    if (inPassage.length !== s.spots.length) {
      ctx.error(p.concat('passage'), 'the passage has ' + inPassage.length + ' {phrase' + (inPassage.length === 1 ? '' : 's') + '} in curly brackets, but there ' +
        (s.spots.length === 1 ? 'is 1 spot' : 'are ' + s.spots.length + ' spots') + ' listed. Each {phrase} needs one spot, in the same order.');
      return;
    }
    s.spots.forEach(function (sp, i) {
      if (sp && typeof sp.text === 'string' && plain(sp.text) !== plain(inPassage[i])) {
        ctx.error(p.concat('spots', i, 'text'), 'spot ' + (i + 1) + ' should match the ' + (i + 1) + (['st', 'nd', 'rd'][i] || 'th') + ' {phrase} in the passage, which is "' + inPassage[i] + '".');
      }
    });
    const tells = tellCount(s);
    if (!tells) ctx.error(p.concat('spots'), 'at least one spot needs "tell: true", or there\'s nothing to find.');
    if (s.find != null && (s.find < 1 || s.find > tells)) ctx.error(p.concat('find'), '"find" is ' + s.find + ' but there ' + (tells === 1 ? 'is 1 tell' : 'are ' + tells + ' tells') + ' to find.');
  },
  render: function (s, ctx) {
    const n = ctx.screenNo;
    const tells = tellCount(s);
    const need = s.find || tells;
    const word = s.item_word || 'tell';
    const intro = s.intro || ('Select each part you think is a problem. You\'ll find out straight away if you\'re right. There are ' + words(tells) + ' ' + word + 's to find.');
    let html = '<h2 id="s' + n + 'h">' + esc(s.title) + '</h2>\n  <p>' + inline(intro) + '</p>\n' +
      '  <div class="spot-game" data-tells="' + tells + '" data-need="' + need + '" data-word="' + esc(word) + '"' +
      ' data-done="' + esc(inline(s.done_message || ('Well done. You found {found} of {total}.'))) + '">\n' +
      '    <div class="spot-passage">\n      ' + (s.label ? '<span class="label">' + esc(s.label) + '</span>\n      ' : '') + renderPassage(s, n) + '\n    </div>\n' +
      '    <div class="spot-side">\n' +
      '      <p class="spot-count">0 of ' + tells + ' ' + esc(word) + 's found</p>\n' +
      '      <h3 class="spot-list-title">What you\'ve found</h3>\n' +
      '      <ol class="spot-list"></ol>\n' +
      '      <p class="spot-empty muted">Nothing yet. Select a phrase in the ' + (s.label ? esc(String(s.label).toLowerCase()) : 'passage') + '.</p>\n' +
      '      <div class="spot-done result pass" hidden tabindex="-1"></div>\n' +
      '      <p class="spot-live sr-only" role="status"></p>\n' +
      '      <button type="button" class="btn secondary spot-show" hidden>Show the ones I missed</button>\n' +
      '    </div>\n  </div>';
    if (s.tip) html += '\n  <p class="tip">' + inline(s.tip) + '</p>';
    return [{ title: s.menu_title || s.title, html }];
  }
};
