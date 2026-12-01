// Groundwork website: the Owner page (Groundwork staff only). The server checks who may use it (/api/owner).
(function () {
  'use strict';
  var GW = window.GW;
  var root = document.getElementById('owner');
  if (!GW || !root) return;
  var $ = function (id) { return document.getElementById(id); };
  var token = null;
  // Plan names, from the site's settings (config.js). A licence can cover several plans.
  function planNames(list) {
    var P = window.GW_PLANS || {};
    var n = (list || []).slice().sort(function (a, b) { var o = window.GW_PLAN_ORDER || []; return o.indexOf(a) - o.indexOf(b); }).map(function (k) { return P[k] ? P[k].name : k; });
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join('');
  }
  var teams = [];

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function day(iso) {
    try { return new Date(iso).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return String(iso).slice(0, 10); }
  }
  function api(path, body) {
    var opts = { headers: { Authorization: 'Bearer ' + token } };
    if (body) { opts.method = 'POST'; opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (o) { o.status = r.status; return o; });
    }, function () { return { status: 0, error: 'We couldn\'t reach the server. Check your connection and try again.' }; });
  }

  function load() {
    return api('/api/owner').then(function (out) {
      root.setAttribute('aria-busy', 'false');
      if (out.status !== 200) {
        root.querySelectorAll('.team-card').forEach(function (c) { c.hidden = true; });
        $('o-lede').textContent = '';
        var n = $('o-notice');
        n.className = 'notice warn';
        n.textContent = out.error || 'We couldn\'t load this page.';
        n.hidden = false;
        return;
      }
      render(out);
      return release();
    });
  }

  function render(o) {
    $('o-lede').textContent = 'Every customer, their plans and licences, and what is due for renewal.';
    $('o-teams').textContent = o.totals.teams;
    $('o-seats').textContent = o.totals.seats;
    $('o-scorm').textContent = o.totals.scorm;
    $('o-active').textContent = o.totals.activeLearners;

    var rb = $('o-renew');
    rb.innerHTML = '';
    o.renewals.forEach(function (r) {
      var tr = el('tr');
      tr.appendChild(el('td', {}, day(r.date)));
      tr.appendChild(el('th', { scope: 'row' }, r.team));
      tr.appendChild(el('td', {}, r.what));
      tr.appendChild(el('td', {}, r.admins.join(', ') || '–'));
      rb.appendChild(tr);
    });
    $('o-renew-none').hidden = o.renewals.length > 0;
    rb.closest('.table-scroll').hidden = !o.renewals.length;

    var sel = $('o-team');
    var keep = sel.value;
    sel.querySelectorAll('option:not([value=""])').forEach(function (x) { x.remove(); });
    o.teams.forEach(function (t) {
      sel.appendChild(el('option', { value: t.id }, t.name + (t.admins.length ? ' (' + t.admins[0] + ')' : '')));
    });
    sel.value = keep;
    showNew();

    var lb = $('o-list');
    lb.innerHTML = '';
    o.teams.forEach(function (t) {
      var tr = el('tr');
      tr.appendChild(el('th', { scope: 'row' }, t.name));
      tr.appendChild(el('td', {}, t.admins.join(', ') || '–'));
      tr.appendChild(el('td', {}, t.web ? planNames(t.web.plans || [t.web.plan]) + ', ' + t.web.used + ' of ' + t.web.seats + ' seats used, ' + (t.web.status === 'cancelled' ? 'cancelled' : 'renews ' + day(t.web.renews_at)) : '–'));
      tr.appendChild(el('td', {}, t.scorm ? (t.scorm.active ? 'Active' : 'Not active') + ', ' + day(t.scorm.starts_on) + ' to ' + day(t.scorm.ends_on) + ', ' + Number(t.scorm.staff_limit).toLocaleString('en-NZ') + ' staff' + (t.scorm.note ? ' (' + t.scorm.note + ')' : '') : '–'));
      lb.appendChild(tr);
    });
    teams = o.teams;
  }

  // ---------- SCORM licences ----------
  function showNew() {
    var isNew = !$('o-team').value;
    $('o-new').hidden = !isNew;
    if (!isNew) {
      var t = teams.find(function (x) { return x.id === $('o-team').value; });
      if (t && t.scorm) {
        $('o-start').value = t.scorm.starts_on;
        $('o-end').value = t.scorm.ends_on;
        $('o-staff').value = t.scorm.staff_limit;
        $('o-note').value = t.scorm.note || '';
      }
    }
  }
  $('o-team').addEventListener('change', showNew);
  (function defaults() {
    var now = new Date();
    var end = new Date(now.getTime());
    end.setFullYear(end.getFullYear() + 1);
    end.setDate(end.getDate() - 1);
    $('o-start').value = now.toISOString().slice(0, 10);
    $('o-end').value = end.toISOString().slice(0, 10);
  })();

  $('o-scorm-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = this;
    var body = {
      team: f.elements.team.value || undefined,
      teamName: f.elements.teamName.value.trim(), email: f.elements.email.value.trim(),
      starts_on: f.elements.starts_on.value, ends_on: f.elements.ends_on.value,
      staff_limit: Number(f.elements.staff_limit.value), note: f.elements.note.value.trim()
    };
    GW.busy(f, true);
    api('/api/owner/scorm', body).then(function (out) {
      GW.busy(f, false);
      if (out.status !== 200) return GW.show('os', 'error', out.error || 'We couldn\'t save the licence. Please try again.');
      f.elements.teamName.value = '';
      f.elements.email.value = '';
      load().then(function () {
        $('o-team').value = out.team;
        showNew();
        GW.show('os', 'ok', 'Licence saved. Their admin can now download the SCORM packages from their Team page.'
          + (body.team ? '' : ' Tell them to log in, or create an account, with ' + body.email + '.'));
      });
    });
  });

  // ---------- Update notices ----------
  function release() {
    return api('/api/owner/notify', { check: true }).then(function (out) {
      var box = $('o-release');
      box.innerHTML = '';
      var send = $('o-send');
      if (out.status !== 200) { box.textContent = out.error || 'No release notes found.'; send.disabled = true; return; }
      box.appendChild(el('p', {}, 'Newest release: ' + day(out.release.date) + ', ' + out.changed + '.'));
      var ul = el('ul');
      out.release.notes.forEach(function (n) { ul.appendChild(el('li', {}, n)); });
      box.appendChild(ul);
      box.appendChild(el('p', {}, out.sent
        ? 'Already sent on ' + day(out.sent.sent_at) + ' to ' + out.sent.sent_to + ' admins.'
        : 'This will go to ' + out.recipients + (out.recipients === 1 ? ' admin.' : ' admins.')));
      send.disabled = !!out.sent || !out.recipients;
    });
  }
  $('o-send').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api('/api/owner/notify', {}).then(function (out) {
      if (out.status !== 200) { b.disabled = false; return GW.show('on', 'error', out.error || 'We couldn\'t send the notice. Please try again.'); }
      release().then(function () { GW.show('on', 'ok', 'Sent to ' + out.emailed + (out.emailed === 1 ? ' admin.' : ' admins.') + (out.partly ? ' ' + out.partly : '')); });
    });
  });

  GW.whenSignedIn(function (session) { token = session.access_token; return load(); }, 'owner.html');
})();
