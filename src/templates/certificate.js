'use strict';
const S = require('./shared');
const { esc, inline } = require('../text');

// A certificate of completion. It unlocks once the learner passes the module's knowledge check
// (or straight away if the module has none). It shows the learner's name (from the LMS when there is one,
// otherwise typed by the learner), the course, the date and the best score, and can be downloaded as a PDF (drawn in the browser) or printed.
module.exports = {
  name: 'certificate',
  summary: 'A certificate of completion with the learner\'s name, course, date and score, ready to download as a PDF or print.',
  screens: 1,
  schema: {
    title: 'text', 'menu_title?': 'text', 'intro?': 'md',
    'heading?': 'text', 'course?': 'text', 'statement?': 'text', 'note?': 'md'
  },
  check: function (s, p, ctx) {
    if (ctx.module && Array.isArray(ctx.module.screens)) {
      const quizAt = ctx.module.screens.findIndex(function (x) { return x && x.template === 'knowledge-check'; });
      const certAt = ctx.module.screens.indexOf(s);
      if (quizAt > certAt && certAt !== -1) ctx.error(p, 'the certificate must come after the knowledge check, because it unlocks when the learner passes.');
    }
  },
  render: function (s, ctx) {
    const n = ctx.screenNo;
    const m = ctx.module;
    const course = s.course || m.level;
    const heading = s.heading || 'Certificate of completion';
    const statement = s.statement || 'has completed';
    const todo = ctx.quizScreen ? 'Your certificate unlocks when you pass the questions on screen ' + ctx.quizScreen + '.' : '';
    let html = '<h2 id="s' + n + 'h">' + esc(s.title) + '</h2>\n';
    if (s.intro) html += '  <p>' + inline(s.intro) + '</p>\n';
    html += '  <p class="cert-locked finish todo"' + (todo ? '' : ' hidden') + '>' + esc(todo) + '</p>\n' +
      '  <div class="cert-ready" hidden>\n' +
      '    <div class="field cert-name-field">\n      <label for="certName' + n + '">Your name, as it should appear on the certificate</label>\n' +
      '      <input type="text" id="certName' + n + '" class="cert-name-input" autocomplete="name">\n    </div>\n' +
      '    <div class="cert" role="group" aria-labelledby="certHead' + n + '">\n' +
      '      <p class="cert-brand">Groundwork AI Training</p>\n' +
      '      <p class="cert-heading" id="certHead' + n + '">' + esc(heading) + '</p>\n' +
      '      <p class="cert-small">This is to certify that</p>\n' +
      '      <p class="cert-name" data-empty="Your name">Your name</p>\n' +
      '      <p class="cert-small">' + esc(statement) + '</p>\n' +
      '      <p class="cert-course">' + esc(course) + '</p>\n' +
      '      <p class="cert-module">' + esc(m.id) + ' ' + esc(m.title) + '</p>\n' +
      '      <dl class="cert-facts">\n' +
      '        <div><dt>Date</dt><dd class="cert-date"></dd></div>\n' +
      (ctx.quizScreen ? '        <div><dt>Score</dt><dd class="cert-score"></dd></div>\n' : '') +
      '      </dl>\n' +
      '    </div>\n' +
      '    <div class="row">\n      <button type="button" class="btn cert-save">Download certificate (PDF)</button>\n' +
      '      <button type="button" class="btn secondary cert-print">Print</button>\n    </div>\n' +
      '    <p class="muted cert-help" role="status" aria-live="polite">Download a PDF copy to keep, or print it.</p>\n' +
      '  </div>';
    if (s.note) html += '\n  <p class="next">' + inline(s.note) + '</p>';
    return [{ title: s.menu_title || s.title, html, cls: 'cert-screen', attrs: { 'data-module': m.id } }];
  }
};
