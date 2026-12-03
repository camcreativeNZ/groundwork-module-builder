'use strict';
// "Chat simulation": a pretend chat between a character and an AI tool. At each step the learner picks
// what the character sends next. The best choice adds the message and the reply to the chat and moves
// on. A weaker choice shows the reply it would have got, plus a coach note, and the learner picks again.
// Not marked and nothing is sent to the LMS. Every choice is a real button; new messages are announced
// and focus moves to them, so it works by keyboard and screen reader.
//
//   start:              messages already in the chat, each "- me: ..." or "- ai: ..."
//   steps:
//     - question: What should Maeve send next?
//       choices:
//         - { text: what she sends, reply: what the AI tool says back, note: coach note, best: true }
const S = require('./shared');
const { esc, inline, blocks } = S;
const { list } = require('../schema');

const choice = { text: 'md', reply: 'md', note: 'md', 'best?': 'bool' };
const step = { question: 'text', choices: list(choice, { min: 2, max: 4 }) };

function msg(who, label, text) {
  return '<div class="msg ' + who + '"><span class="msg-who">' + esc(label) + '</span>' + blocks(text) + '</div>';
}

module.exports = {
  name: 'chat-sim',
  summary: 'A pretend chat with an AI tool: the learner picks what the character sends next and sees how each choice changes the reply. Not marked.',
  screens: 1,
  schema: {
    title: 'text', 'menu_title?': 'text', 'intro?': 'md',
    who: 'text',
    'ai_label?': 'text',
    'start?': list({ 'me?': 'md', 'ai?': 'md' }, { min: 1, max: 6 }),
    steps: list(step, { min: 1, max: 6 }),
    'done_message?': 'md',
    'tip?': 'md'
  },
  check: function (s, p, ctx) {
    (Array.isArray(s.start) ? s.start : []).forEach(function (m, i) {
      if (m && typeof m === 'object' && (m.me == null) === (m.ai == null)) {
        ctx.error(p.concat('start', i), 'each opening message is either "me:" (the character) or "ai:" (the AI tool\'s reply), not both or neither.');
      }
    });
    (Array.isArray(s.steps) ? s.steps : []).forEach(function (st, i) {
      if (!st || !Array.isArray(st.choices)) return;
      const best = st.choices.filter(function (c) { return c && c.best; }).length;
      if (best !== 1) ctx.error(p.concat('steps', i, 'choices'), 'step ' + (i + 1) + ' needs exactly one choice with "best: true" (it has ' + best + '). That\'s the one that moves the chat on.');
    });
  },
  render: function (s, ctx) {
    const n = ctx.screenNo;
    const ai = s.ai_label || 'AI assistant';
    const total = s.steps.length;
    let html = '<h2 id="s' + n + 'h">' + esc(s.title) + '</h2>\n';
    if (s.intro) html += '  <p>' + inline(s.intro) + '</p>\n';
    html += '  <div class="chat" data-total="' + total + '" data-who="' + esc(s.who) + '" data-ai="' + esc(ai) + '">\n' +
      '    <div class="chat-log" role="log" aria-label="' + esc(s.who) + '\'s chat with the ' + esc(ai) + '">\n' +
      (s.start || []).map(function (m) {
        return '      ' + (m.me != null ? msg('me', s.who, m.me) : msg('ai', ai, m.ai));
      }).join('\n') + '\n    </div>\n';
    s.steps.forEach(function (st, i) {
      const id = 'chat' + n + '-' + i;
      html += '    <fieldset class="chat-step" data-i="' + i + '"' + (i ? ' hidden' : '') + '>\n' +
        '      <legend id="' + id + '" tabindex="-1"><span class="chat-count">Step ' + (i + 1) + ' of ' + total + '</span>' +
        '<span class="chat-ask">' + esc(st.question) + '</span></legend>\n' +
        '      <div class="chat-choices">\n' +
        st.choices.map(function (c, k) {
          return '        <button type="button" class="chat-choice" data-best="' + (c.best ? 'yes' : 'no') + '" data-k="' + k + '">' +
            '<span class="chat-choice-text">' + inline(c.text) + '</span><span class="chat-tried" hidden> (tried)</span></button>';
        }).join('\n') + '\n      </div>\n' +
        // What each choice leads to. The player copies these into the chat or the "try" panel.
        st.choices.map(function (c, k) {
          return '      <div class="chat-out" data-k="' + k + '" hidden>\n        ' + msg('me', s.who, c.text) + '\n        ' + msg('ai', ai, c.reply) +
            '\n        <p class="chat-note ' + (c.best ? 'good' : 'weak') + '"><span class="label">' + (c.best ? 'Coach' : 'Coach: try another') + '</span>' + inline(c.note) + '</p>\n      </div>';
        }).join('\n') + '\n' +
        '      <div class="chat-try" tabindex="-1" hidden>\n        <p class="chat-try-title">If ' + esc(s.who) + ' sent that:</p>\n        <div class="chat-try-body"></div>\n' +
        '        <button type="button" class="btn secondary chat-again">Choose another message</button>\n      </div>\n' +
        '    </fieldset>\n';
    });
    html += '    <div class="chat-done result pass" tabindex="-1" hidden>' + inline(s.done_message || 'Well done. That\'s the whole chat.') + '</div>\n' +
      '    <div class="row"><button type="button" class="btn secondary chat-restart">Start again</button></div>\n' +
      '    <p class="sr-only chat-live" role="status"></p>\n  </div>';
    if (s.tip) html += '\n  <p class="tip">' + inline(s.tip) + '</p>';
    return [{ title: s.menu_title || s.title, html }];
  }
};
