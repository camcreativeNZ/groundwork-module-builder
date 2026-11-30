// Groundwork website: the Team page, for team admins. Everything is checked again by our server (/api/team...).
(function () {
  'use strict';
  var GW = window.GW;
  var root = document.getElementById('team');
  if (!GW || !root) return;
  var $ = function (id) { return document.getElementById(id); };
  var token = null;
  var data = null;
  var people = [];          // the rows waiting to be invited, after a check
  var picked = new Set();   // emails ticked in the team list
  var BIN = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';

  // Plan names, from the site's settings (config.js). A licence can cover several plans.
  function planNames(list) {
    var P = window.GW_PLANS || {};
    var n = (list || []).slice().sort(function (a, b) { var o = window.GW_PLAN_ORDER || []; return o.indexOf(a) - o.indexOf(b); }).map(function (k) { return P[k] ? P[k].name : k; });
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join('');
  }
  var STATUS = {
    invited: ['Invited', 'new'], joined: ['Joined, not started', 'new'], started: ['In progress', 'going'],
    finished: ['Finished', 'done'], 'no-seat': ['Admin only, no seat', 'new']
  };

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function day(iso) {
    try { return new Date(iso).toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return iso.slice(0, 10); }
  }
  function money(cents, cur) {
    try { return new Intl.NumberFormat('en-NZ', { style: 'currency', currency: String(cur || 'usd').toUpperCase() }).format(cents / 100); }
    catch (e) { return (cents / 100).toFixed(2) + ' ' + String(cur || '').toUpperCase(); }
  }
  function teamId() { return data && data.team ? data.team.id : new URLSearchParams(location.search).get('team'); }

  function api(path, body) {
    var opts = { headers: { Authorization: 'Bearer ' + token } };
    if (body) {
      opts.method = 'POST';
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(Object.assign({ team: teamId() }, body));
    }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (out) { out.status = r.status; return out; });
    }, function () { return { status: 0, error: 'We couldn\'t reach the server. Check your connection and try again.' }; });
  }

  // ---------- Loading and showing the team ----------

  var loads = 0;
  function load() {
    var id = teamId();
    var mine = ++loads;
    return api('/api/team' + (id ? '?team=' + encodeURIComponent(id) : '')).then(function (out) {
      if (mine !== loads) return;            // a newer load has started: show that one instead
      root.setAttribute('aria-busy', 'false');
      if (out.status !== 200) {
        root.querySelectorAll('.team-card').forEach(function (c) { c.hidden = true; });
        $('team-plan').textContent = '';
        var n = $('team-notice');
        n.className = 'notice warn';
        n.innerHTML = '';
        n.appendChild(document.createTextNode((out.error || 'We couldn\'t load your team.') + ' '));
        n.appendChild(el('a', { href: 'my-learning.html' }, 'Go to My learning'));
        n.hidden = false;
        return;
      }
      data = out;
      var still = new Set(out.people.map(function (p) { return p.email; }));
      picked.forEach(function (e) { if (!still.has(e)) picked.delete(e); });
      render();
    });
  }

  function render() {
    var s = data.summary;
    var l = data.licence;
    $('team-title').textContent = data.team.name;
    document.title = data.team.name + ' · Team · Groundwork AI Training';
    $('team-plan').textContent = l
      ? planNames(l.plans || [l.plan]) + '. ' + (l.open ? (l.status === 'past_due' ? 'Payment overdue: please check your card. ' : '') + 'Renews on ' + day(l.renews_at) + '.' : 'This subscription has ended.')
      : 'This team has no plan.';
    var pick = $('team-pick');
    if (data.teams.length > 1) {
      pick.innerHTML = '';
      data.teams.forEach(function (t) { var o = el('option', { value: t.id }, t.name); if (t.id === data.team.id) o.selected = true; pick.appendChild(o); });
      pick.parentNode.hidden = false;
    }

    $('t-seats').textContent = s.used + ' of ' + s.seats + ' seats used' + (s.free ? ' (' + s.free + ' free)' : '');
    $('t-seatbar').style.width = (s.seats ? Math.min(100, Math.round(s.used / s.seats * 100)) : 0) + '%';
    $('t-invited').textContent = s.invited;
    $('t-started').textContent = s.started;
    $('t-finished').textContent = s.finished;
    $('t-average').textContent = s.average + '%';
    var list = $('t-nudge-list');
    list.innerHTML = '';
    s.notStarted.slice(0, 20).forEach(function (n) { list.appendChild(el('li', {}, n)); });
    if (s.notStarted.length > 20) list.appendChild(el('li', {}, 'and ' + (s.notStarted.length - 20) + ' more'));
    $('t-nudge').hidden = !s.notStarted.length;

    var invited = data.people.filter(function (p) { return p.status === 'invited'; }).length;
    $('t-count').textContent = plural(data.people.length, 'person is', 'people are') + ' on your team: '
      + (data.people.length - invited) + ' joined, ' + invited + ' invited but not joined yet.';
    showPeople();

    // Teams with only a SCORM licence have no web seats to invite people to.
    $('invite-card').hidden = !data.licence;
    $('seats-card').hidden = !(data.licence && data.licence.open);
    $('t-reports-link').hidden = !data.licence;
    $('t-reports-link').querySelector('a').href = 'reports.html?team=' + encodeURIComponent(data.team.id);
    $('scorm').hidden = !data.scorm;
    if (data.scorm) loadScorm();

    $('t-name').value = data.team.name;
    var me = data.people.find(function (p) { return p.you; });
    $('t-adminseat').checked = !!(me && me.learner);
  }

  // The team list, narrowed by the search box and the "Show" choice.
  function showPeople() {
    if (!data || !data.people) return;
    var q = $('f-search').value.trim().toLowerCase();
    var show = $('f-show').value;
    var list = data.people.filter(function (p) {
      if (show === 'invited' && p.status !== 'invited') return false;
      if (show === 'joined' && p.status === 'invited') return false;
      if (show === 'admin' && p.role !== 'admin') return false;
      return !q || (p.email + ' ' + p.name).toLowerCase().indexOf(q) >= 0;
    });
    shown = list;
    var body = $('t-people');
    body.innerHTML = '';
    list.forEach(function (p) { body.appendChild(personRow(p)); });
    if (!list.length) {
      var tr = el('tr');
      tr.appendChild(el('td', { colspan: '6' }, q ? 'No one on your team matches "' + q + '". They haven\'t been invited yet.' : 'No one to show.'));
      body.appendChild(tr);
    }
    $('f-result').textContent = list.length === data.people.length ? '' : 'Showing ' + list.length + ' of ' + data.people.length + '.';
    updateBulk();
  }
  var shown = [];

  // ---------- Ticking people, and removing several at once ----------
  function pickable() { return shown.filter(function (p) { return !p.you; }); }
  function updateBulk() {
    var n = picked.size;
    var b = $('t-remove-sel');
    b.disabled = !n;
    b.textContent = n ? 'Remove selected (' + n + ')' : 'Remove selected';
    var all = $('t-all');
    var can = pickable();
    all.checked = can.length > 0 && can.every(function (p) { return picked.has(p.email); });
    all.indeterminate = !all.checked && can.some(function (p) { return picked.has(p.email); });
    if (!n) { $('t-bulk-confirm').hidden = true; b.hidden = false; }
  }
  $('t-all').addEventListener('change', function () {
    var on = this.checked;
    pickable().forEach(function (p) { if (on) picked.add(p.email); else picked.delete(p.email); });
    showPeople();
  });
  $('t-remove-sel').addEventListener('click', function () {
    var n = picked.size;
    $('t-bulk-text').textContent = 'Remove ' + plural(n, 'person', 'people') + '? Their seats will be free again. ';
    this.hidden = true;
    $('t-bulk-confirm').hidden = false;
    $('t-bulk-yes').focus();
  });
  $('t-bulk-no').addEventListener('click', function () {
    $('t-bulk-confirm').hidden = true;
    $('t-remove-sel').hidden = false;
    $('t-remove-sel').focus();
  });
  $('t-bulk-yes').addEventListener('click', function () {
    var b = this;
    var emails = Array.from(picked);
    b.disabled = true;
    api('/api/team/remove', { emails: emails }).then(function (out) {
      b.disabled = false;
      if (out.status !== 200) return GW.show('p', 'error', out.error || 'We couldn\'t remove them. Please try again.');
      picked.clear();
      load().then(function () { GW.show('p', 'ok', plural(out.removed, 'person has', 'people have') + ' been removed. Their seats are free again.'); $('t-remove-sel').focus(); });
    });
  });
  $('f-search').addEventListener('input', showPeople);
  $('f-show').addEventListener('change', showPeople);

  function personRow(p) {
    var tr = el('tr');
    var pick = el('td', { class: 'pick' });
    if (!p.you) {
      var box = el('input', { type: 'checkbox', 'aria-label': 'Select ' + (p.name || p.email) });
      box.checked = picked.has(p.email);
      box.addEventListener('change', function () { if (box.checked) picked.add(p.email); else picked.delete(p.email); updateBulk(); });
      pick.appendChild(box);
    }
    tr.appendChild(pick);
    var who = el('td');
    who.appendChild(el('span', { class: 'person-name' }, (p.name || p.email) + (p.you ? ' (you)' : '')));
    if (p.name) who.appendChild(el('span', { class: 'person-email' }, p.email));
    if (p.role === 'admin') { who.appendChild(document.createTextNode(' ')); who.appendChild(el('span', { class: 'pill going' }, 'Admin')); }
    tr.appendChild(who);
    var st = STATUS[p.status] || [p.status, 'new'];
    var stc = el('td');
    stc.appendChild(el('span', { class: 'pill ' + st[1] }, st[0]));
    tr.appendChild(stc);
    tr.appendChild(el('td', { class: 'num' }, p.learner && p.status !== 'invited' ? p.completed + ' of ' + p.total + ' (' + p.percent + '%)' : '–'));
    tr.appendChild(el('td', {}, p.last ? day(p.last) : '–'));
    var act = el('td');
    if (!p.you) actions(act, p);
    tr.appendChild(act);
    return tr;
  }

  function actions(cell, p) {
    cell.innerHTML = '';
    var box = el('div', { class: 'row-actions' });
    var label = p.name || p.email;
    var rm = el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove ' + label, title: 'Remove ' + label });
    rm.innerHTML = BIN;
    rm.addEventListener('click', function () { confirmRemove(cell, p); });
    var rl = el('button', { type: 'button', class: 'link-btn' }, p.role === 'admin' ? 'Make learner' : 'Make admin');
    rl.appendChild(el('span', { class: 'visually-hidden' }, ' ' + label));
    rl.addEventListener('click', function () {
      api('/api/team/role', { email: p.email, role: p.role === 'admin' ? 'learner' : 'admin' }).then(function (out) {
        if (out.status !== 200) return GW.show('p', 'error', out.error || 'We couldn\'t change that. Please try again.');
        load().then(function () { GW.show('p', 'ok', label + (p.role === 'admin' ? ' is now a learner.' : ' is now an admin.')); });
      });
    });
    box.appendChild(rl);
    box.appendChild(rm);
    cell.appendChild(box);
  }

  // Removing asks once, in the row itself.
  function confirmRemove(cell, p) {
    var label = p.name || p.email;
    cell.innerHTML = '';
    var box = el('div', { class: 'row-actions' });
    box.appendChild(el('p', { class: 'confirm-text' }, 'Remove ' + label + '?'));
    var yes = el('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Yes, remove');
    var no = el('button', { type: 'button', class: 'btn btn-secondary btn-sm' }, 'Cancel');
    yes.addEventListener('click', function () {
      yes.disabled = true;
      api('/api/team/remove', { email: p.email }).then(function (out) {
        if (out.status !== 200) { actions(cell, p); return GW.show('p', 'error', out.error || 'We couldn\'t remove them. Please try again.'); }
        load().then(function () { GW.show('p', 'ok', label + ' has been removed. Their seat is free again.'); });
      });
    });
    no.addEventListener('click', function () { actions(cell, p); cell.querySelector('button').focus(); });
    box.appendChild(yes);
    box.appendChild(no);
    cell.appendChild(box);
    yes.focus();
  }

  // ---------- SCORM downloads ----------

  function size(bytes) { return bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB'; }

  function loadScorm() {
    return api('/api/team/scorm?team=' + encodeURIComponent(teamId())).then(function (out) {
      if (out.status !== 200) { $('scorm-lic').textContent = out.error || 'We couldn\'t load your downloads.'; return; }
      var l = out.licence;
      $('scorm-lic').textContent = l.active
        ? 'Your SCORM licence runs until ' + day(l.ends_on) + ', for up to ' + Number(l.staff_limit).toLocaleString('en-NZ') + ' staff.'
        : 'Your SCORM licence ' + (l.ends_on < new Date().toISOString().slice(0, 10) ? 'ended on ' + day(l.ends_on) : 'starts on ' + day(l.starts_on)) + ', so packages can\'t be downloaded right now. Packages already in your LMS keep working. Contact us to renew.';

      var rel = $('scorm-releases');
      rel.innerHTML = '';
      out.releases.slice(0, 5).forEach(function (r) {
        var li = el('li');
        li.appendChild(el('time', { datetime: r.date }, day(r.date)));
        li.appendChild(document.createTextNode(': ' + r.notes.join(' ')));
        rel.appendChild(li);
      });
      $('scorm-changes').hidden = !out.releases.length;

      var paths = $('scorm-pathways');
      paths.innerHTML = '';
      out.pathways.forEach(function (p) {
        var li = el('li');
        var info = el('span');
        info.appendChild(el('strong', {}, p.level));
        info.appendChild(el('span', { class: 'dl-meta' }, ' · ' + plural(p.count, 'module', 'modules') + ' · ' + size(p.size)));
        li.appendChild(info);
        li.appendChild(dlButton(p.file, 'Download all', p.level + (p.course ? ' course' : ' pathway'), l.active));
        paths.appendChild(li);
      });

      var body = $('scorm-modules');
      body.innerHTML = '';
      out.modules.forEach(function (m) {
        var tr = el('tr');
        var who = el('td');
        who.appendChild(el('span', { class: 'person-name' }, m.id + ' ' + m.title));
        who.appendChild(el('span', { class: 'person-email' }, m.level + ' · ' + size(m.size)));
        if (m.updated) { who.appendChild(document.createTextNode(' ')); who.appendChild(el('span', { class: 'pill warn' }, 'Updated')); }
        tr.appendChild(who);
        tr.appendChild(el('td', {}, String(m.version)));
        tr.appendChild(el('td', {}, m.date ? day(m.date) : '–'));
        var c = el('td');
        c.appendChild(dlButton(m.file, 'Download', m.id + ' ' + m.title, l.active));
        tr.appendChild(c);
        body.appendChild(tr);
      });
    });
  }

  function dlButton(file, label, what, active) {
    var b = el('button', { type: 'button', class: 'btn btn-secondary btn-sm' }, label);
    b.appendChild(el('span', { class: 'visually-hidden' }, ' ' + what));
    b.disabled = !active;
    b.addEventListener('click', function () {
      b.disabled = true;
      GW.show('sc', 'none');
      fetch('/api/team/scorm/file?team=' + encodeURIComponent(teamId()) + '&f=' + encodeURIComponent(file), { headers: { Authorization: 'Bearer ' + token } })
        .then(function (r) {
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (o) { throw new Error(o.error || 'bad'); });
          return r.blob().then(function (blob) {
            saveBlob(blob, file);
            GW.show('sc', 'ok', file + ' is downloading.');
          });
        })
        .catch(function (x) { GW.show('sc', 'error', x && x.message !== 'bad' ? x.message : 'We couldn\'t download that file. Please try again.'); })
        .then(function () { b.disabled = false; });
    });
    return b;
  }

  function saveBlob(blob, name) {
    var a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---------- Progress spreadsheet ----------

  $('t-download').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    fetch('/api/team/progress.csv?team=' + encodeURIComponent(teamId()), { headers: { Authorization: 'Bearer ' + token } }).then(function (r) {
      if (!r.ok) throw new Error('bad');
      var name = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'team-progress.csv';
      return r.blob().then(function (blob) {
        var a = el('a', { href: URL.createObjectURL(blob), download: name });
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        GW.show('p', 'ok', 'Your spreadsheet is downloading.');
      });
    }).catch(function () { GW.show('p', 'error', 'We couldn\'t make the spreadsheet. Please try again.'); })
      .then(function () { b.disabled = false; });
  });

  // ---------- Reading a list of people (typed in, or a CSV file) ----------

  // Splits CSV text into rows of cells. Handles quotes, and commas, semicolons or tabs between cells.
  function parseCsv(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t'
      : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell.trim()); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    row.push(cell.trim());
    rows.push(row);
    return rows.filter(function (r) { return r.some(function (x) { return x !== ''; }); });
  }

  // Turns rows into people: finds the email (and name) columns from a heading row, or guesses them.
  function toPeople(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.toLowerCase(); });
    var e = head.findIndex(function (h) { return /e-?mail/.test(h); });
    var hasHead = e >= 0 && !/@/.test(rows[0][e]);
    var n = -1, fn = -1, ln = -1;
    if (hasHead) {
      n = head.findIndex(function (h) { return /^(full )?name$/.test(h); });
      fn = head.findIndex(function (h) { return /^(first|given)/.test(h); });
      ln = head.findIndex(function (h) { return /^(last|family|sur)/.test(h); });
      rows = rows.slice(1);
    }
    return rows.map(function (r) {
      var email, name;
      if (hasHead) {
        email = r[e] || '';
        name = n >= 0 ? r[n] : [fn >= 0 ? r[fn] : '', ln >= 0 ? r[ln] : ''].join(' ').trim();
      } else {
        var at = r.findIndex(function (x) { return /@/.test(x); });
        email = at >= 0 ? r[at] : r[0];
        name = r.filter(function (x, i) { return i !== (at >= 0 ? at : 0) && x; }).join(' ');
      }
      // "Sam Lee <sam@example.com>" works too.
      var angle = /^(.*)<([^>]+)>\s*$/.exec(email || '');
      if (angle) { email = angle[2]; name = name || angle[1].replace(/"/g, '').trim(); }
      return { email: (email || '').trim(), name: (name || '').trim() };
    });
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve('');
      if (file.size > 2 * 1024 * 1024) return reject(new Error('That file is too big. Please upload a CSV file under 2 MB.'));
      if (!/\.(csv|txt)$/i.test(file.name) && !/csv|text/.test(file.type)) return reject(new Error('Please upload a CSV file. In Excel or Numbers, choose File > Export or Save As > CSV.'));
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = function () { reject(new Error('We couldn\'t read that file. Please try again.')); };
      r.readAsText(file);
    });
  }

  // ---------- Inviting: check first, then send ----------

  var inviteForm = $('invite-form');
  inviteForm.addEventListener('submit', function (e) {
    e.preventDefault();
    GW.show('i', 'none');
    var file = inviteForm.elements.file.files[0];
    readFile(file).then(function (csv) {
      var list = toPeople(parseCsv(inviteForm.elements.list.value)).concat(toPeople(parseCsv(csv)));
      if (!list.length) throw new Error('Add at least one email address, or upload a spreadsheet.');
      if (list.length > 1000) throw new Error('That\'s ' + list.length + ' people. Please invite up to 1,000 at a time.');
      GW.busy(inviteForm, true);
      return api('/api/team/invite', { people: list, check: true }).then(function (out) {
        GW.busy(inviteForm, false);
        if (out.status !== 200) throw new Error(out.error || 'We couldn\'t check the list. Please try again.');
        people = list;
        preview(out);
      });
    }).catch(function (x) { GW.busy(inviteForm, false); GW.show('i', 'error', x.message); });
  });

  function preview(out) {
    var box = $('i-preview');
    var ready = out.ready;
    var text = ready ? plural(ready, 'person is', 'people are') + ' ready to invite.' : 'No one on this list can be invited.';
    if (out.problems) text += ' ' + plural(out.problems, 'row has a problem', 'rows have a problem') + ' and will be skipped. To include them, fix your list and check it again.';
    text += ' You have ' + plural(out.free, 'free seat', 'free seats') + '.';
    if (out.needMore) text += ' You need ' + plural(out.needMore, 'more seat', 'more seats') + ' to invite everyone. Add seats below, then check the list again.';
    $('i-summary').textContent = text;
    var tb = $('i-problems');
    tb.innerHTML = '';
    out.rows.filter(function (r) { return !r.ok; }).slice(0, 200).forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', { class: 'num' }, String(r.line)));
      tr.appendChild(el('td', {}, r.email || '(blank)'));
      tr.appendChild(el('td', {}, r.problem));
      tb.appendChild(tr);
    });
    $('i-problems-wrap').hidden = !out.problems;
    var send = $('i-send');
    send.textContent = 'Send ' + plural(ready, 'invitation', 'invitations');
    send.disabled = !ready || out.needMore > 0;
    if (out.needMore) $('s-add').value = out.needMore;
    GW.show('ic', 'none');
    box.hidden = false;
    $('i-preview-h').focus();
  }

  $('i-send').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api('/api/team/invite', { people: people }).then(function (out) {
      if (out.status !== 200) { b.disabled = false; return GW.show('ic', 'error', out.error || 'We couldn\'t send the invitations. Please try again.'); }
      resetInvite();
      var msg = plural(out.invited, 'person has', 'people have') + ' been invited.';
      if (out.emailProblem) msg += ' They are on your team, but some invitation emails couldn\'t be sent. Ask them to create an account on this site with the email address you entered.';
      else msg += ' We\'ve emailed them a link to get started.';
      load().then(function () { GW.show('i', 'ok', msg); inviteForm.querySelector('textarea').focus(); });
    });
  });

  function resetInvite() {
    $('i-preview').hidden = true;
    inviteForm.reset();
    people = [];
  }
  $('i-cancel').addEventListener('click', function () { resetInvite(); GW.show('i', 'none'); inviteForm.querySelector('textarea').focus(); });

  // ---------- Adding seats ----------

  var seatsForm = $('seats-form');
  var quoted = 0;
  seatsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    GW.show('sa', 'none');
    var add = Math.floor(Number(seatsForm.elements.add.value));
    if (!(add >= 1)) return GW.show('sa', 'error', 'Choose how many seats to add.');
    GW.busy(seatsForm, true);
    api('/api/team/seats', { add: add, check: true }).then(function (out) {
      GW.busy(seatsForm, false);
      if (out.status !== 200) return GW.show('sa', 'error', out.error || 'We couldn\'t check the price. Please try again.');
      quoted = add;
      var when = data.licence ? day(data.licence.renews_at) : 'your renewal date';
      $('s-quote-text').textContent = (out.amount !== null && out.amount !== undefined
        ? 'Adding ' + plural(add, 'seat', 'seats') + ' costs ' + money(out.amount, out.currency) + ' today, for the rest of this year.'
        : 'Adding ' + plural(add, 'seat', 'seats') + ' will be charged today, for the rest of this year.')
        + ' From ' + when + ', your subscription renews with ' + out.total + ' seats. The card on your account is charged.';
      $('s-quote').hidden = false;
      $('s-quote-text').focus();
    });
  });
  $('s-pay').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api('/api/team/seats', { add: quoted }).then(function (out) {
      b.disabled = false;
      if (out.status !== 200) return GW.show('sa', 'error', out.error || 'We couldn\'t add the seats. Please try again.');
      $('s-quote').hidden = true;
      load().then(function () {
        GW.show('sa', 'ok', 'Done. Your team now has ' + out.seats + ' seats. Stripe will email you a receipt.');
        if (!$('i-preview').hidden) GW.show('ic', 'ok', 'You have more seats now. Select "Check the list" again to continue.');
      });
    });
  });
  $('s-cancel').addEventListener('click', function () { $('s-quote').hidden = true; seatsForm.elements.add.focus(); });

  // ---------- Team settings ----------

  $('name-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = this;
    var name = f.elements.name.value.trim();
    if (!name) return GW.show('tn', 'error', 'Please give the team a name.');
    GW.busy(f, true);
    api('/api/team/settings', { name: name }).then(function (out) {
      GW.busy(f, false);
      if (out.status !== 200) return GW.show('tn', 'error', out.error || 'We couldn\'t save the name. Please try again.');
      load().then(function () { GW.show('tn', 'ok', 'Team name saved.'); });
    });
  });
  $('seat-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = this;
    var on = f.elements.adminSeat.checked;
    GW.busy(f, true);
    api('/api/team/settings', { adminSeat: on }).then(function (out) {
      GW.busy(f, false);
      if (out.status !== 200) return GW.show('ts', 'error', out.error || 'We couldn\'t save that. Please try again.');
      load().then(function () { GW.show('ts', 'ok', on ? 'Saved. You take a seat and can do the modules.' : 'Saved. You manage the team without taking a seat.'); });
    });
  });

  $('team-pick').addEventListener('change', function () {
    data = { team: { id: this.value } };
    history.replaceState(null, '', 'team.html?team=' + encodeURIComponent(this.value));
    load();
  });

  GW.whenSignedIn(function (session) { token = session.access_token; return load(); }, 'team.html');
})();
