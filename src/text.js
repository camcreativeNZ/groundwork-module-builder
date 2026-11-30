'use strict';
// Turns the simple text formatting used in module files into HTML.
//   **bold**   *italic*   ==highlight==   `code`
// Blank lines start a new paragraph. Lines starting "1. " or "- " become lists.
// A block fenced with ``` lines (optionally ```python, ```json ...) becomes a code box with a Copy button.

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatText(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/==(.+?)==/g, '<mark>$1</mark>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<em>$2</em>');
}

// Text inside `backticks` is shown as code and is never treated as bold, italic or highlight.
function inline(s) {
  return String(s == null ? '' : s).split(/`([^`\n]+)`/).map(function (part, i) {
    return i % 2 ? '<code>' + esc(part) + '</code>' : formatText(part);
  }).join('');
}

const CODE_LANGS = {
  python: 'Python', py: 'Python', js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript',
  json: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', md: 'Markdown', markdown: 'Markdown',
  bash: 'Terminal', sh: 'Terminal', shell: 'Terminal', console: 'Terminal', text: 'Text', http: 'HTTP'
};

function dedent(code) {
  const lines = String(code).replace(/\s+$/, '').split('\n');
  const indents = lines.filter(function (l) { return l.trim(); }).map(function (l) { return l.match(/^[ \t]*/)[0].length; });
  const cut = indents.length ? Math.min.apply(null, indents) : 0;
  return lines.map(function (l) { return l.slice(cut); }).join('\n');
}

// A code box. Newlines are written as &#10; so templates that tidy up line breaks can't flatten the code.
function codeBlock(code, lang, label) {
  const name = label || CODE_LANGS[String(lang || '').toLowerCase()] || 'Code';
  return '<figure class="code-block"><figcaption class="label">' + esc(name) + '</figcaption>' +
    '<pre tabindex="0"><code>' + esc(dedent(code)).replace(/\n/g, '&#10;') + '</code></pre>' +
    '<div class="code-actions"><button type="button" class="btn secondary code-copy" aria-label="Copy ' + esc(name) + ' code" data-copied="Copied.">Copy</button>' +
    '<span class="status code-copy-status" role="status"></span></div></figure>';
}

function textBlocks(s, pClass) {
  if (s == null || !String(s).trim()) return '';
  const chunks = String(s).trim().split(/\n\s*\n/);
  const pOpen = pClass ? '<p class="' + pClass + '">' : '<p>';
  return chunks.map(function (chunk) {
    const lines = chunk.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length && lines.every(function (l) { return /^\d+[.)]\s/.test(l); })) {
      return '<ol>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^\d+[.)]\s+/, '')) + '</li>'; }).join('') + '</ol>';
    }
    if (lines.length && lines.every(function (l) { return /^[-•]\s/.test(l); })) {
      return '<ul>' + lines.map(function (l) { return '<li>' + inline(l.replace(/^[-•]\s+/, '')) + '</li>'; }).join('') + '</ul>';
    }
    return pOpen + inline(lines.join(' ')) + '</p>';
  }).join('\n');
}

const FENCE = /^[ \t]*```([\w+-]*)[^\n]*\n([\s\S]*?)\n[ \t]*```[ \t]*$/gm;

function blocks(s, pClass) {
  if (s == null) return '';
  const src = String(s);
  const out = [];
  let last = 0;
  let m;
  FENCE.lastIndex = 0;
  while ((m = FENCE.exec(src))) {
    out.push(textBlocks(src.slice(last, m.index), pClass));
    out.push(codeBlock(m[2], m[1]));
    last = FENCE.lastIndex;
  }
  out.push(textBlocks(src.slice(last), pClass));
  return out.filter(Boolean).join('\n');
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
function words(n) { return NUMBER_WORDS[n] || String(n); }

function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

module.exports = { esc, inline, blocks, codeBlock, words, slug };
