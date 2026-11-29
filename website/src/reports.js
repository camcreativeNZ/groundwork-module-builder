// Groundwork website: the Reports page, for team admins. The server checks who may see what (/api/team/report).
(function () {
  'use strict';
  var GW = window.GW;
  var root = document.getElementById('reports');
  if (!GW || !root) return;
  var $ = function (id) { return document.getElementById(id); };
  var LEVELS = ['Foundations', 'Practitioner', 'Advanced', 'Manager', 'Leader', 'AI at Work Essentials'];
  var data = null;
  var range = { from: '', to: '' };
  var tables = {};         // the figures on screen, ready for the spreadsheet downloads

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function day(iso) {
    try { return new Date(iso).toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return String(iso).slice(0, 10); }
  }
  function pct(n, d) { return d ? Math.round(n / d * 100) : 0; }
  function avg(list) { return list.length ? Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length) : null; }

  // A module counts as finished when it's completed inside the chosen dates (or at any time, with no dates).
  function finished(r) {
    if (!r || r.status !== 'completed') return false;
    var d = (r.completed_at || r.updated_at || '').slice(0, 10);
    return (!range.from || d >= range.from) && (!range.to || d <= range.to);
  }

  function fill(tbody, rows) {
    var b = $(tbody);
    b.innerHTML = '';
    rows.forEach(function (cells) {
      var tr = el('tr');
      cells.forEach(function (c, i) { tr.appendChild(el(i === 0 ? 'th' : 'td', i === 0 ? { scope: 'row' } : (typeof c === 'number' || /%$/.test(c) ? { class: 'num' } : {}), String(c))); });
      b.appendChild(tr);
    });
  }

  function render() {
    var people = data.people;
    var mods = data.modules;
    var byPerson = {};
    data.rows.forEach(function (r) { (byPerson[r.email] = byPerson[r.email] || {})[r.module] = r; });

    // By pathway
    var pathRows = LEVELS.map(function (level) {
      var inLevel = mods.filter(function (m) { return m.level === level; });
      if (!inLevel.length) return null;
      var done = 0, shares = [];
      people.forEach(function (p) {
        var mine = byPerson[p.email] || {};
        var n = inLevel.filter(function (m) { return finished(mine[m.id]); }).length;
        if (n === inLevel.length) done++;
        shares.push(pct(n, inLevel.length));
      });
      return [level, inLevel.length, done, (avg(shares) || 0) + '%'];
    }).filter(Boolean);
    fill('r-path', pathRows);
    tables.path = [['Pathway', 'Modules', 'People finished', 'Average progress (%)']].concat(pathRows.map(function (r) { return [r[0], r[1], r[2], parseInt(r[3], 10)]; }));

    // By module
    var modRows = mods.map(function (m) {
      var fin = 0, part = 0, none = 0, scores = [];
      people.forEach(function (p) {
        var r = (byPerson[p.email] || {})[m.id];
        if (!r) none++;
        else if (finished(r)) { fin++; if (r.score !== null && r.score !== undefined) scores.push(r.score); }
        else if (r.status !== 'completed') part++;
      });
      var a = avg(scores);
      return [m.id + ' ' + m.title, fin, part, none, a === null ? '–' : a + '%'];
    });
    fill('r-mod', modRows);
    tables.mod = [['Module', 'Finished', 'Part way', 'Not started', 'Average quiz score (%)']].concat(modRows.map(function (r) { return [r[0], r[1], r[2], r[3], r[4] === '–' ? '' : parseInt(r[4], 10)]; }));

    // Everyone, module by module (for the spreadsheet)
    tables.person = [['Name', 'Email', 'Module', 'Status', 'Finished on', 'Quiz score (%)']];
    people.forEach(function (p) {
      mods.forEach(function (m) {
        var r = (byPerson[p.email] || {})[m.id];
        tables.person.push([p.name, p.email, m.id + ' ' + m.title, status(r), finished(r) && r.completed_at ? r.completed_at.slice(0, 10) : '', r && r.score !== null && r.score !== undefined ? r.score : '']);
      });
    });
    showPerson(byPerson);
  }

  function status(r) {
    if (!r) return 'Not started';
    if (finished(r)) return r.passed === false ? 'Finished, quiz not passed' : 'Finished';
    if (r.status === 'completed') return 'Finished outside these dates';
    return 'Part way';
  }

  function showPerson(byPerson) {
    var who = $('r-who').value;
    var p = data.people.find(function (x) { return x.email === who; });
    if (!p) { fill('r-person', []); $('r-person-sum').textContent = data.people.length ? '' : 'No one has a seat yet.'; return; }
    var mine = byPerson[p.email] || {};
    var rows = data.modules.map(function (m) {
      var r = mine[m.id];
      return [m.id + ' ' + m.title, status(r), finished(r) && r.completed_at ? day(r.completed_at) : '–', r && r.score !== null && r.score !== undefined ? r.score + '%' : '–'];
    });
    fill('r-person', rows);
    var n = data.modules.filter(function (m) { return finished(mine[m.id]); }).length;
    $('r-person-sum').textContent = (p.name || p.email) + (p.joined ? '' : ' (invited, not joined yet)') + ': ' + n + ' of ' + data.modules.length + ' modules finished (' + pct(n, data.modules.length) + '%).';
  }

  function byPersonNow() {
    var map = {};
    data.rows.forEach(function (r) { (map[r.email] = map[r.email] || {})[r.module] = r; });
    return map;
  }

  // ---------- Spreadsheets ----------
  function cell(v) {
    var s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  var NAMES = { path: 'by-pathway', mod: 'by-module', person: 'by-person' };
  root.querySelectorAll('[data-csv]').forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-csv');
      var text = '﻿' + tables[key].map(function (r) { return r.map(cell).join(','); }).join('\r\n') + '\r\n';
      var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: 'team-report-' + NAMES[key] + '-' + new Date().toISOString().slice(0, 10) + '.csv' });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
  });

  // ---------- Dates ----------
  $('r-range').addEventListener('submit', function (e) {
    e.preventDefault();
    range.from = this.elements.from.value;
    range.to = this.elements.to.value;
    if (range.from && range.to && range.to < range.from) { var t = range.from; range.from = range.to; range.to = t; }
    $('r-range-note').textContent = range.from || range.to
      ? 'Showing modules finished ' + (range.from ? 'from ' + day(range.from) : '') + (range.from && range.to ? ' ' : '') + (range.to ? 'up to ' + day(range.to) : '') + '.'
      : 'Showing all dates.';
    if (data) render();
  });
  $('r-clear').addEventListener('click', function () {
    $('r-range').reset();
    range = { from: '', to: '' };
    $('r-range-note').textContent = 'Showing all dates.';
    if (data) render();
  });
  $('r-who').addEventListener('change', function () { if (data) showPerson(byPersonNow()); });

  GW.whenSignedIn(function (session) {
    var team = new URLSearchParams(location.search).get('team');
    return fetch('/api/team/report' + (team ? '?team=' + encodeURIComponent(team) : ''), { headers: { Authorization: 'Bearer ' + session.access_token } })
      .then(function (r) { return r.json().then(function (o) { o.status = r.status; return o; }); })
      .then(function (out) {
        root.setAttribute('aria-busy', 'false');
        if (out.status !== 200) {
          root.querySelectorAll('.team-card').forEach(function (c) { c.hidden = true; });
          var n = $('r-notice');
          n.className = 'notice warn';
          n.textContent = out.error || 'We couldn\'t load the reports.';
          n.hidden = false;
          $('r-lede').textContent = '';
          return;
        }
        data = out;
        $('r-title').textContent = 'Reports: ' + out.team.name;
        document.title = 'Reports · ' + out.team.name + ' · Groundwork AI Training';
        document.querySelector('.page-head .eyebrow a').href = 'team.html?team=' + encodeURIComponent(out.team.id);
        $('r-lede').textContent = out.people.length + (out.people.length === 1 ? ' person has' : ' people have') + ' a seat, across ' + out.modules.length + ' modules.';
        var sel = $('r-who');
        out.people.slice().sort(function (a, b) { return (a.name || a.email).localeCompare(b.name || b.email); }).forEach(function (p) {
          sel.appendChild(el('option', { value: p.email }, (p.name ? p.name + ' (' + p.email + ')' : p.email)));
        });
        render();
      });
  }, 'reports.html');
})();
