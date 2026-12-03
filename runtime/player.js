/* Groundwork module player. Shared by every module: navigation, progress, interactions,
   marking and SCORM 2004 tracking. Module content lives in index.html, not here. */
(function () {
  'use strict';

  var screens = Array.prototype.slice.call(document.querySelectorAll('.screen'));
  var total = screens.length;
  var current = 0;
  var quizDone = false;
  var moduleName = document.body.dataset.module || document.title;
  var quiz = document.getElementById('quiz');
  var PASS = quiz ? parseInt(quiz.dataset.pass, 10) : 0;
  var QUESTIONS = quiz ? quiz.querySelectorAll('.q').length : 0;
  var bestScore = 0;
  var passed = false;

  /* ---------- SCORM start ---------- */
  SCORM.init();
  if (SCORM.connected) {
    var loc = parseInt(SCORM.get('cmi.location'), 10);
    if (!isNaN(loc) && loc >= 0 && loc < total) current = loc;
    var status = SCORM.get('cmi.completion_status');
    if (status === 'unknown' || status === 'not attempted' || status === '') {
      SCORM.set('cmi.completion_status', 'incomplete');
    }
    if (quiz) {
      SCORM.set('cmi.score.min', 0);
      SCORM.set('cmi.score.max', QUESTIONS);
      passed = SCORM.get('cmi.success_status') === 'passed';
      bestScore = parseInt(SCORM.get('cmi.score.raw'), 10) || 0;
    } else {
      passed = status === 'completed';
    }
    SCORM.commit();
  }

  /* ---------- Navigation ---------- */
  var prevBtn = document.getElementById('prevBtn');
  var nextBtn = document.getElementById('nextBtn');
  var counter = document.getElementById('counter');
  var progress = document.getElementById('progress');
  var fill = document.getElementById('progressFill');

  function show(i, focus) {
    screens.forEach(function (s, n) { s.hidden = n !== i; });
    current = i;
    counter.textContent = 'Screen ' + (i + 1) + ' of ' + total + ': ' + screens[i].dataset.title;
    progress.setAttribute('aria-valuenow', i + 1);
    fill.style.width = ((i + 1) / total * 100) + '%';
    prevBtn.disabled = i === 0;
    nextBtn.hidden = i === total - 1;
    document.title = screens[i].dataset.title + ' · ' + moduleName;
    if (focus) {
      var h = screens[i].querySelector('h2');
      h.setAttribute('tabindex', '-1');
      h.focus();
      window.scrollTo(0, 0);
    }
    if (SCORM.connected) { SCORM.set('cmi.location', i); SCORM.commit(); }
    if (!quiz && i === total - 1 && !passed) {
      passed = true;
      if (SCORM.connected) { SCORM.set('cmi.completion_status', 'completed'); SCORM.commit(); }
    }
    if (screens[i].querySelector('.finish')) updateFinish();
    if (screens[i].querySelector('.cert-ready')) updateCert();
  }

  prevBtn.addEventListener('click', function () { if (current > 0) show(current - 1, true); });
  nextBtn.addEventListener('click', function () { if (current < total - 1) show(current + 1, true); });

  /* ---------- Reveal buttons ---------- */
  document.querySelectorAll('[data-reveal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var panel = document.getElementById(btn.dataset.reveal);
      var open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? (btn.dataset.hideLabel || 'Hide the answer') : (btn.dataset.showLabel || 'Show the answer');
    });
  });

  /* ---------- Flip cards ---------- */
  document.querySelectorAll('.flip').forEach(function (card) {
    card.addEventListener('click', function () {
      var on = card.getAttribute('aria-pressed') === 'true';
      card.setAttribute('aria-pressed', String(!on));
    });
  });

  /* ---------- Spot the tells ---------- */
  // Each phrase is a button. Selecting one reveals whether it's a tell, adds it to the "found" list
  // and reads the feedback out. After three tries the learner can ask to see the ones they missed.
  document.querySelectorAll('.spot-game').forEach(function (game) {
    var spots = Array.prototype.slice.call(game.querySelectorAll('.spot'));
    var total = parseInt(game.dataset.tells, 10);
    var need = parseInt(game.dataset.need, 10);
    var word = game.dataset.word;
    var count = game.querySelector('.spot-count');
    var live = game.querySelector('.spot-live');
    var listEl = game.querySelector('.spot-list');
    var empty = game.querySelector('.spot-empty');
    var done = game.querySelector('.spot-done');
    var showBtn = game.querySelector('.spot-show');
    var tries = 0, found = 0, finished = false;

    function addItem(spot, kind, label) {
      var li = document.createElement('li');
      li.className = 'spot-item ' + kind;
      var name = spot.dataset.name.replace(/[,:;]+$/, '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      li.innerHTML = '<strong>' + label + ': \u201c' + name + '\u201d</strong><br>' + spot.dataset.fb;
      listEl.appendChild(li);
      empty.hidden = true;
    }
    function mark(spot, kind, label) {
      spot.setAttribute('aria-pressed', 'true');
      spot.classList.add(kind);
      var badge = spot.querySelector('.spot-badge');
      badge.textContent = label;
      badge.hidden = false;
      addItem(spot, kind, label);
    }
    function update() {
      count.textContent = found + ' of ' + total + ' ' + word + 's found';
      if (finished) done.innerHTML = game.dataset.done.replace('{found}', found).replace('{total}', total);
      else if (found >= need) finish(false);
      showBtn.hidden = found >= total || (!finished && tries < 3) || game.classList.contains('all-shown');
    }
    function finish(gaveUp) {
      finished = true;
      done.hidden = false;
      done.innerHTML = game.dataset.done.replace('{found}', found).replace('{total}', total);
      showBtn.hidden = found >= total || game.classList.contains('all-shown');
      if (gaveUp) done.focus();
    }
    spots.forEach(function (spot) {
      spot.addEventListener('click', function () {
        if (spot.getAttribute('aria-pressed') === 'true') { live.textContent = ''; live.textContent = spot.querySelector('.spot-badge').textContent + '. ' + spot.dataset.fb.replace(/<[^>]+>/g, ''); return; }
        tries++;
        var isTell = spot.dataset.tell === 'yes';
        if (isTell) found++;
        mark(spot, isTell ? 'tell' : 'fine', isTell ? 'Tell' : 'Fine');
        live.textContent = (isTell ? 'Tell. ' : 'This one is fine. ') + spot.dataset.fb.replace(/<[^>]+>/g, '') + ' ' + found + ' of ' + total + ' found.';
        update();
      });
    });
    showBtn.addEventListener('click', function () {
      spots.forEach(function (spot) {
        if (spot.dataset.tell === 'yes' && spot.getAttribute('aria-pressed') !== 'true') mark(spot, 'missed', 'Missed');
      });
      showBtn.hidden = true;
      game.classList.add('all-shown');
      if (!finished) finish(true);
      else done.focus();
      live.textContent = 'All the ' + word + 's are now shown, with feedback, in the list.';
    });
  });

  /* ---------- This or that ---------- */
  // One pair at a time. Choosing a line moves on to the next pair; after the last one the learner
  // sees a plain-text summary of their choices, grouped by part, to copy.
  document.querySelectorAll('.tot').forEach(function (box) {
    var pairs = Array.prototype.slice.call(box.querySelectorAll('.tot-pair'));
    var result = box.querySelector('.tot-result');
    var summary = box.querySelector('.tot-summary');
    var live = box.querySelector('.tot-live');
    var status = box.querySelector('.tot-status');
    function showPair(i) {
      pairs.forEach(function (p, n) { p.hidden = n !== i; });
      result.hidden = true;
      pairs[i].querySelector('legend').focus();
    }
    function build() {
      var groups = [], byPart = {};
      pairs.forEach(function (p) {
        var picked = p.querySelector('.tot-option[aria-pressed="true"]');
        if (!picked) return;
        var part = p.dataset.part || '';
        if (!byPart[part]) { byPart[part] = []; groups.push(part); }
        byPart[part].push(picked.dataset.summary);
      });
      return groups.map(function (g) {
        return (g ? g + ':\n' : '') + byPart[g].map(function (l) { return '- ' + l; }).join('\n');
      }).join('\n\n');
    }
    pairs.forEach(function (p, i) {
      p.querySelectorAll('.tot-option').forEach(function (opt) {
        opt.addEventListener('click', function () {
          p.querySelectorAll('.tot-option').forEach(function (o) { o.setAttribute('aria-pressed', String(o === opt)); });
          if (i < pairs.length - 1) { showPair(i + 1); live.textContent = 'Saved. Pair ' + (i + 2) + ' of ' + pairs.length + '.'; return; }
          pairs.forEach(function (x) { x.hidden = true; });
          summary.textContent = build();
          status.textContent = '';
          result.hidden = false;
          result.querySelector('.tot-result-title').focus();
          live.textContent = 'All done. Your summary is ready to copy.';
        });
      });
      var back = p.querySelector('.tot-back');
      if (back) back.addEventListener('click', function () { showPair(i - 1); });
    });
    box.querySelector('.tot-copy').addEventListener('click', function () {
      var btn = this;
      copyText(summary.textContent,
        function () { status.textContent = btn.getAttribute('data-copied'); },
        function () { status.textContent = 'Copy didn\'t work. Select the summary and copy it yourself.'; });
    });
    box.querySelector('.tot-restart').addEventListener('click', function () {
      box.querySelectorAll('.tot-option').forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
      showPair(0);
    });
  });

  /* ---------- Chat simulation ---------- */
  // The best choice adds the message, the reply and a coach note to the chat, then shows the next step.
  // A weaker choice shows what would have happened in a panel, and the learner picks again.
  document.querySelectorAll('.chat').forEach(function (chat) {
    var log = chat.querySelector('.chat-log');
    var steps = Array.prototype.slice.call(chat.querySelectorAll('.chat-step'));
    var done = chat.querySelector('.chat-done');
    var live = chat.querySelector('.chat-live');
    function out(step, k) { return step.querySelector('.chat-out[data-k="' + k + '"]'); }
    function showStep(i) {
      steps.forEach(function (s, n) { s.hidden = n !== i; });
      done.hidden = true;
    }
    steps.forEach(function (step, i) {
      var tryBox = step.querySelector('.chat-try');
      step.querySelectorAll('.chat-choice').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var o = out(step, btn.dataset.k);
          if (btn.dataset.best === 'yes') {
            var turn = document.createElement('div');
            turn.className = 'chat-turn';
            turn.tabIndex = -1;
            turn.innerHTML = o.innerHTML;
            log.appendChild(turn);
            tryBox.hidden = true;
            if (i < steps.length - 1) {
              showStep(i + 1);
              live.textContent = 'Message sent and reply added. Step ' + (i + 2) + ' of ' + steps.length + ' is below.';
            } else {
              steps.forEach(function (s) { s.hidden = true; });
              done.hidden = false;
              live.textContent = 'Message sent and reply added. That\'s the end of the chat.';
            }
            turn.focus();
            return;
          }
          btn.classList.add('tried');
          btn.querySelector('.chat-tried').hidden = false;
          tryBox.querySelector('.chat-try-body').innerHTML = o.innerHTML;
          tryBox.hidden = false;
          tryBox.focus();
          live.textContent = 'That one doesn\'t help much. The reply and a coach note are shown.';
        });
      });
      step.querySelector('.chat-again').addEventListener('click', function () {
        tryBox.hidden = true;
        step.querySelector('legend').focus();
      });
    });
    chat.querySelector('.chat-restart').addEventListener('click', function () {
      chat.querySelectorAll('.chat-turn').forEach(function (t) { t.remove(); });
      chat.querySelectorAll('.chat-choice').forEach(function (b) { b.classList.remove('tried'); b.querySelector('.chat-tried').hidden = true; });
      chat.querySelectorAll('.chat-try').forEach(function (t) { t.hidden = true; });
      showStep(0);
      steps[0].querySelector('legend').focus();
      live.textContent = 'Chat cleared. Step 1 of ' + steps.length + '.';
    });
  });

  /* ---------- Try it ---------- */
  document.querySelectorAll('.screen').forEach(function (screen) {
    var fields = Array.prototype.slice.call(screen.querySelectorAll('textarea[data-try]'));
    if (!fields.length) return;
    var joined = screen.querySelector('.joined-prompt');
    var copyStatus = screen.querySelector('.copy-status');
    function text() { return fields.map(function (f) { return f.value.trim(); }).filter(Boolean).join('\n\n'); }
    function update() {
      var t = text();
      joined.textContent = t || joined.dataset.empty;
      joined.classList.toggle('empty', !t);
    }
    fields.forEach(function (f) { f.addEventListener('input', update); });
    update();
    screen.querySelector('.copy-btn').addEventListener('click', function () {
      var t = text();
      if (!t) { copyStatus.textContent = 'Type your prompt first.'; return; }
      var copyBtn = screen.querySelector('.copy-btn');
      function done() { copyStatus.textContent = copyBtn.getAttribute('data-copied') || 'Copied. Paste it into Claude.'; }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'absolute'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { copyStatus.textContent = 'Copy didn\'t work. Select the text and copy it yourself.'; }
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(t).then(done, fallback);
      } else { fallback(); }
    });
  });

  /* ---------- Code boxes ---------- */
  function copyText(t, done, failed) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'absolute'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { failed(); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback);
    else fallback();
  }
  document.querySelectorAll('.code-block').forEach(function (box) {
    var btn = box.querySelector('.code-copy');
    var status = box.querySelector('.code-copy-status');
    btn.addEventListener('click', function () {
      copyText(box.querySelector('pre').textContent,
        function () { status.textContent = btn.getAttribute('data-copied') || 'Copied.'; },
        function () { status.textContent = 'Copy didn\'t work. Select the code and copy it yourself.'; });
    });
  });

  /* ---------- Matching questions ---------- */
  var allMatchButtons = [];
  var matchSets = Array.prototype.slice.call(document.querySelectorAll('.q.match')).map(function (fs) {
    var chips = Array.prototype.slice.call(fs.querySelectorAll('.chip'));
    var slots = Array.prototype.slice.call(fs.querySelectorAll('.slot'));
    var statusEl = fs.querySelector('.match-status');
    var emptyLabel = slots.length ? slots[0].querySelector('.slot-label').textContent : 'Choose';
    var selected = null;
    allMatchButtons = allMatchButtons.concat(chips, slots);

    function selectChip(chip) {
      chips.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
      selected = chip;
      if (chip) {
        chip.setAttribute('aria-pressed', 'true');
        statusEl.textContent = chip.dataset.part + ' selected. Now choose a line.';
      }
    }
    function clearSlot(s) {
      delete s.dataset.value;
      s.querySelector('.slot-label').textContent = emptyLabel;
      s.classList.remove('filled');
      s.removeAttribute('aria-label');
    }
    function place(slot, part) {
      slots.forEach(function (s) { if (s !== slot && s.dataset.value === part) clearSlot(s); });
      slot.dataset.value = part;
      slot.querySelector('.slot-label').textContent = part;
      slot.classList.add('filled');
      slot.setAttribute('aria-label', part + ' placed. Select to change.');
      statusEl.textContent = part + ' placed.';
      selectChip(null);
    }
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () { if (!quizDone) selectChip(selected === chip ? null : chip); });
      chip.addEventListener('dragstart', function (e) {
        if (quizDone) { e.preventDefault(); return; }
        e.dataTransfer.setData('text/plain', chip.dataset.part);
      });
    });
    slots.forEach(function (slot) {
      slot.addEventListener('click', function () {
        if (quizDone) return;
        if (selected) place(slot, selected.dataset.part);
        else if (slot.dataset.value) { clearSlot(slot); statusEl.textContent = 'Cleared. Select a part to place.'; }
        else statusEl.textContent = 'Select a part first, then choose this line.';
      });
      slot.addEventListener('dragover', function (e) { if (!quizDone) { e.preventDefault(); slot.classList.add('over'); } });
      slot.addEventListener('dragleave', function () { slot.classList.remove('over'); });
      slot.addEventListener('drop', function (e) {
        e.preventDefault(); slot.classList.remove('over');
        var part = e.dataTransfer.getData('text/plain');
        if (part && !quizDone) place(slot, part);
      });
    });
    return {
      el: fs,
      answered: function () { return slots.every(function (s) { return !!s.dataset.value; }); },
      correct: function () { return slots.every(function (s) { return s.dataset.value === s.dataset.correct; }); },
      reset: function () { slots.forEach(clearSlot); selectChip(null); statusEl.textContent = ''; }
    };
  });
  function matchFor(fs) { for (var i = 0; i < matchSets.length; i++) if (matchSets[i].el === fs) return matchSets[i]; return null; }

  /* ---------- Marking ---------- */
  if (quiz) {
    var result = document.getElementById('result');
    var retry = document.getElementById('retryQuiz');
    var submit = document.getElementById('submitQuiz');

    // "Check my answers" is a plain button, not a form submit, so marking still works where forms are blocked
    // (for example a sandboxed preview or app viewer).
    quiz.addEventListener('submit', function (e) { e.preventDefault(); mark(); });
    submit.addEventListener('click', mark);
    function mark() {
      var score = 0, unanswered = 0;
      var fieldsets = Array.prototype.slice.call(quiz.querySelectorAll('.q'));
      fieldsets.forEach(function (fs) {
        var m = matchFor(fs), correct;
        if (m) {
          if (!m.answered()) unanswered++;
          correct = m.correct();
        } else {
          var picked = fs.querySelector('input:checked');
          if (!picked) unanswered++;
          correct = !!picked && picked.value === fs.dataset.answer;
        }
        fs._correct = correct;
      });

      if (unanswered) {
        result.className = 'result warn';
        result.textContent = 'Please answer all ' + quiz.dataset.totalWords + ' questions first. ' + unanswered + (unanswered === 1 ? ' is' : ' are') + ' still blank.';
        result.focus();
        return;
      }

      fieldsets.forEach(function (fs) {
        var fb = fs.querySelector('.feedback');
        fb.hidden = false;
        fb.className = 'feedback ' + (fs._correct ? 'right' : 'wrong');
        fb.innerHTML = '<strong>' + (fs._correct ? 'Correct.' : 'Not quite.') + '</strong> ' + fb.dataset.fb;
        fs.querySelectorAll('input').forEach(function (inp) { inp.disabled = true; });
        if (fs._correct) score++;
      });

      quizDone = true;
      allMatchButtons.forEach(function (b) { b.disabled = true; });
      submit.hidden = true;

      bestScore = Math.max(bestScore, score);
      var thisPass = score >= PASS;
      passed = passed || thisPass;

      result.className = 'result ' + (thisPass ? 'pass' : 'fail');
      result.innerHTML = '<strong>You scored ' + score + ' out of ' + QUESTIONS + '.</strong> ' + (thisPass ? quiz.dataset.passMsg : quiz.dataset.failMsg);
      retry.hidden = thisPass;
      result.focus();

      if (SCORM.connected) {
        SCORM.set('cmi.score.raw', bestScore);
        SCORM.set('cmi.score.scaled', (bestScore / QUESTIONS).toFixed(2));
        SCORM.set('cmi.success_status', passed ? 'passed' : 'failed');
        SCORM.set('cmi.completion_status', 'completed');
        SCORM.commit();
      }
    }

    retry.addEventListener('click', function () {
      quizDone = false;
      quiz.reset();
      quiz.querySelectorAll('input').forEach(function (inp) { inp.disabled = false; });
      quiz.querySelectorAll('.feedback').forEach(function (fb) { fb.hidden = true; });
      allMatchButtons.forEach(function (b) { b.disabled = false; });
      matchSets.forEach(function (m) { m.reset(); });
      result.textContent = ''; result.className = 'result';
      submit.hidden = false; retry.hidden = true;
      quiz.querySelector('legend').scrollIntoView();
      quiz.querySelector('input, .chip').focus();
    });
  }


  /* ---------- Certificate ---------- */
  // Unlocks once the learner has passed (or straight away when there's no knowledge check).
  // The name comes from the LMS when there is one ("Downie, Campbell" becomes "Campbell Downie"); otherwise the learner types it.
  function lmsName() {
    var raw = SCORM.connected ? String(SCORM.get('cmi.learner_name') || '').trim() : '';
    if (raw.indexOf(',') > 0) {
      var bits = raw.split(',');
      raw = (bits.slice(1).join(',').trim() + ' ' + bits[0].trim()).trim();
    }
    return raw;
  }
  function updateCert() {
    document.querySelectorAll('.cert-screen').forEach(function (screen) {
      var ready = screen.querySelector('.cert-ready');
      var locked = screen.querySelector('.cert-locked');
      var unlocked = !quiz || passed;
      ready.hidden = !unlocked;
      locked.hidden = unlocked || !locked.textContent;
      if (!unlocked) return;
      var input = screen.querySelector('.cert-name-input');
      var nameEl = screen.querySelector('.cert-name');
      var fromLms = lmsName();
      if (fromLms && !input.value) input.value = fromLms;
      nameEl.textContent = input.value.trim() || nameEl.dataset.empty;
      nameEl.classList.toggle('empty', !input.value.trim());
      screen.querySelector('.cert-date').textContent = new Date().toLocaleDateString(document.documentElement.lang || 'en-NZ', { day: 'numeric', month: 'long', year: 'numeric' });
      var scoreEl = screen.querySelector('.cert-score');
      if (scoreEl) scoreEl.textContent = bestScore + ' out of ' + QUESTIONS;
    });
  }
  // Draws the certificate on a canvas (always in the light theme's colours) and saves it as a one-page
  // landscape A4 PDF. This works where printing is blocked, such as some LMS windows and app previews.
  function certColours() {
    var root = document.documentElement;
    var had = root.getAttribute('data-theme');
    root.setAttribute('data-theme', 'light');
    var cs = getComputedStyle(root);
    var get = function (n) { return cs.getPropertyValue(n).trim(); };
    var c = { surface: get('--surface'), ink: get('--ink'), soft: get('--ink-soft'), accent: get('--accent'), line: get('--line'),
      head: get('--font-head') || getComputedStyle(document.body).fontFamily, body: getComputedStyle(document.body).fontFamily };
    if (had === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', had);
    return c;
  }
  function drawCert(screen) {
    var W = 1754, H = 1240;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var g = canvas.getContext('2d');
    var c = certColours();
    var text = function (sel) { var el = screen.querySelector(sel); return el ? el.textContent.trim() : ''; };
    g.fillStyle = c.surface; g.fillRect(0, 0, W, H);
    g.strokeStyle = c.accent; g.lineWidth = 8; g.strokeRect(48, 48, W - 96, H - 96);
    g.lineWidth = 3; g.strokeRect(72, 72, W - 144, H - 144);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    function line(str, y, size, weight, colour, family, spacing) {
      var px = size;
      do { g.font = weight + ' ' + px + 'px ' + family; px -= 2; } while (g.measureText(str).width > W - 320 && px > 16);
      if ('letterSpacing' in g) g.letterSpacing = spacing || '0px';
      g.fillStyle = colour; g.fillText(str, W / 2, y);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      return g.measureText(str).width;
    }
    line(text('.cert-brand').toUpperCase(), 215, 30, '700', c.accent, c.head, '4px');
    line(text('.cert-heading'), 335, 80, '700', c.ink, c.head);
    line(text('.cert-heading + .cert-small'), 450, 36, '400', c.soft, c.body);
    var nameW = line(text('.cert-name'), 580, 76, '700', c.ink, c.head);
    var under = Math.max(nameW + 60, W * 0.5);
    g.strokeStyle = c.line; g.lineWidth = 3;
    g.beginPath(); g.moveTo(W / 2 - under / 2, 615); g.lineTo(W / 2 + under / 2, 615); g.stroke();
    var smalls = screen.querySelectorAll('.cert .cert-small');
    line(smalls.length > 1 ? smalls[1].textContent.trim() : '', 700, 36, '400', c.soft, c.body);
    line(text('.cert-course'), 800, 58, '700', c.accent, c.head);
    line(text('.cert-module'), 875, 36, '400', c.soft, c.body);
    var facts = screen.querySelectorAll('.cert-facts > div');
    var gap = 520, start = W / 2 - gap * (facts.length - 1) / 2;
    facts.forEach(function (f, i) {
      var x = start + gap * i;
      g.textAlign = 'center';
      g.font = '400 26px ' + c.body; g.fillStyle = c.soft;
      if ('letterSpacing' in g) g.letterSpacing = '3px';
      g.fillText(f.querySelector('dt').textContent.trim().toUpperCase(), x, 1010);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      g.font = '700 38px ' + c.body; g.fillStyle = c.ink;
      g.fillText(f.querySelector('dd').textContent.trim(), x, 1065);
    });
    return canvas;
  }
  function pdfFromJpeg(bytes, w, h, title) {
    var enc = function (str) { var a = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) a[i] = str.charCodeAt(i) & 255; return a; };
    var safe = String(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, '');
    var parts = [], offsets = [], length = 0;
    var push = function (chunk) { parts.push(chunk); length += chunk.length; };
    var draw = 'q 842 0 0 595 0 0 cm /Im0 Do Q';
    push(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    var objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
      null,
      '<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream',
      '<< /Title (' + safe + ') /Producer (Groundwork) >>'
    ];
    objs.forEach(function (o, i) {
      offsets.push(length);
      push(enc((i + 1) + ' 0 obj\n'));
      if (o === null) {
        push(enc('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bytes.length + ' >>\nstream\n'));
        push(bytes);
        push(enc('\nendstream'));
      } else push(enc(o));
      push(enc('\nendobj\n'));
    });
    var xref = length;
    var table = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' +
      offsets.map(function (n) { return ('000000000' + n).slice(-10) + ' 00000 n \n'; }).join('');
    push(enc(table + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'));
    return new Blob(parts, { type: 'application/pdf' });
  }
  function saveCert(screen, help) {
    var canvas = drawCert(screen);
    var data = atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]);
    var bytes = new Uint8Array(data.length);
    for (var i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
    var name = screen.querySelector('.cert-name').textContent.trim();
    var blob = pdfFromJpeg(bytes, canvas.width, canvas.height, 'Certificate: ' + name);
    var tidy = function (t) { return t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); };
    var file = 'Groundwork-' + tidy(screen.dataset.module || 'module') + '-Certificate-' + (tidy(name) || 'learner') + '.pdf';
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = file; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    help.textContent = 'Your certificate has been saved as ' + file + '. Check your downloads folder.';
  }
  document.querySelectorAll('.cert-screen').forEach(function (screen) {
    var input = screen.querySelector('.cert-name-input');
    var help = screen.querySelector('.cert-help');
    input.addEventListener('input', updateCert);
    var needName = function () {
      if (input.value.trim()) return false;
      help.textContent = 'Type your name first, so it appears on the certificate.'; input.focus(); return true;
    };
    screen.querySelector('.cert-save').addEventListener('click', function () {
      if (needName()) return;
      help.textContent = 'Making your certificate…';
      var go = function () {
        try { saveCert(screen, help); } catch (e) { help.textContent = 'Your certificate couldn\'t be saved here. Try Print instead, or open the module in another browser.'; }
      };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go); else go();
    });
    screen.querySelector('.cert-print').addEventListener('click', function () {
      if (needName()) return;
      help.textContent = 'If no print window opens, use Download certificate instead.';
      document.body.classList.add('printing-cert');
      try { window.print(); } catch (e) { /* the message above already offers the download */ }
      document.body.classList.remove('printing-cert');
    });
  });

  /* ---------- Finish message ---------- */
  function updateFinish() {
    var note = document.querySelector('.finish');
    if (!note) return;
    if (passed) { note.className = 'finish done'; note.textContent = note.dataset.done; }
    else { note.className = 'finish todo'; note.textContent = note.dataset.todo; }
  }

  /* ---------- Exit ---------- */
  window.addEventListener('pagehide', function () {
    if (!SCORM.connected) return;
    SCORM.set('cmi.exit', passed ? 'normal' : 'suspend');
    SCORM.finish();
  });

  show(current, false);
})();
