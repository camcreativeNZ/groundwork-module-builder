'use strict';
// "This or that": quick pairs of lines. For each pair the learner picks the one that sounds more like
// them, and at the end gets a plain-text summary of their choices (grouped by part) to copy.
// Nothing is marked or sent to the LMS. Every choice is a real button, so it works by keyboard
// and screen reader; focus moves to the next pair after each choice.
const S = require('./shared');
const { esc, inline } = S;
const { list } = require('../schema');

const option = { text: 'md', summary: 'text' };
const pair = { 'part?': 'part', 'question?': 'text', this: option, that: option };

module.exports = {
  name: 'this-or-that',
  summary: 'Quick pairs: the learner picks the line that sounds more like them, then copies a summary of their choices. Not marked.',
  screens: 1,
  schema: {
    title: 'text', 'menu_title?': 'text', 'intro?': 'md',
    'question?': 'text',
    pairs: list(pair, { min: 2, max: 12 }),
    'summary_title?': 'text',
    'done_message?': 'md',
    'tip?': 'md'
  },
  render: function (s, ctx) {
    const n = ctx.screenNo;
    const total = s.pairs.length;
    const ask = s.question || 'Which sounds more like you?';
    let html = '<h2 id="s' + n + 'h">' + esc(s.title) + '</h2>\n';
    if (s.intro) html += '  <p>' + inline(s.intro) + '</p>\n';
    html += '  <div class="tot" data-total="' + total + '">\n';
    s.pairs.forEach(function (p, i) {
      const part = p.part ? ctx.parts[p.part] : null;
      const id = 'tot' + n + '-' + i;
      html += '    <fieldset class="tot-pair" data-i="' + i + '"' + (part ? ' data-part="' + esc(part.label) + '"' : '') + (i ? ' hidden' : '') + '>\n' +
        '      <legend id="' + id + '" tabindex="-1"><span class="tot-step">Pair ' + (i + 1) + ' of ' + total + '</span>' +
        (part ? ' ' + S.partTag(p.part, ctx) + '<span class="tot-part">' + esc(part.label) + '</span>' : '') +
        '<span class="tot-ask">' + esc(p.question || ask) + '</span></legend>\n' +
        '      <div class="tot-options">\n' +
        ['this', 'that'].map(function (k) {
          return '        <button type="button" class="tot-option" aria-pressed="false" data-summary="' + esc(p[k].summary) + '">' + inline(p[k].text) + '</button>';
        }).join('\n') + '\n      </div>\n' +
        (i ? '      <button type="button" class="tot-back">Back to pair ' + i + '</button>\n' : '') +
        '    </fieldset>\n';
    });
    html += '    <div class="tot-result" hidden>\n' +
      '      <h3 class="tot-result-title" tabindex="-1">' + esc(s.summary_title || 'Your summary') + '</h3>\n' +
      (s.done_message ? '      <p>' + inline(s.done_message) + '</p>\n' : '') +
      '      <pre class="tot-summary" tabindex="0"></pre>\n' +
      '      <div class="row">\n        <button type="button" class="btn tot-copy" data-copied="Copied. Keep it somewhere safe for the next module.">Copy summary</button>\n' +
      '        <button type="button" class="btn secondary tot-restart">Start again</button>\n' +
      '        <span class="status tot-status" role="status"></span>\n      </div>\n' +
      '    </div>\n    <p class="sr-only tot-live" role="status"></p>\n  </div>';
    if (s.tip) html += '\n  <p class="tip">' + inline(s.tip) + '</p>';
    return [{ title: s.menu_title || s.title, html }];
  }
};
