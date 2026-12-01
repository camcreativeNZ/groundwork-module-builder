// Groundwork website: small page behaviours. No outside calls.
(function () {
  'use strict';

  // A short note for features that arrive in a later build step.
  var toast = document.createElement('p');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  document.body.appendChild(toast);
  var timer;
  function say(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(function () { toast.hidden = true; }, 3000);
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-soon]');
    if (!el) return;
    e.preventDefault();
    say(el.getAttribute('data-soon'));
  });

  // Homepage "I'm a..." picker: pressing a role shows the course we suggest for it.
  var picker = document.querySelector('.role-picker');
  if (picker) {
    var roles = [];
    try { roles = JSON.parse(picker.getAttribute('data-roles')) || []; } catch (e) { roles = []; }
    picker.addEventListener('click', function (e) {
      var b = e.target.closest('button.role');
      if (!b) return;
      var r = roles.find(function (x) { return x.id === b.getAttribute('data-role'); });
      if (!r) return;
      picker.querySelectorAll('button.role').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      document.getElementById('role-name').textContent = r.name;
      document.getElementById('role-detail').textContent = r.detail;
      document.getElementById('role-link').href = r.href;
    });
  }

  // Pricing: tick courses, see the total. Courses in the Workplace bundle can't be ticked with it.
  var buyForm = document.getElementById('checkout');
  var seats = document.getElementById('seats');
  var total = document.getElementById('total');
  function money(n) { return 'US$' + n.toLocaleString('en-NZ', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function update() {
    var boxes = buyForm.querySelectorAll('input[name=plan]');
    var sum = 0, count = 0;
    boxes.forEach(function (b) {
      // data-in lists the courses that already include this one (the bundle, or Using Claude at work).
      var covered = (b.getAttribute('data-in') || '').split(' ').some(function (k) {
        var o = k && buyForm.querySelector('input[name=plan][value="' + k + '"]');
        return o && o.checked;
      });
      if (covered) b.checked = false;
      b.disabled = covered;
      b.closest('label').querySelector('[data-note]').hidden = !covered;
      b.closest('label').querySelector('.plan-what').hidden = covered;
      if (b.checked) { sum += Number(b.getAttribute('data-price')); count++; }
    });
    var n = Math.max(0, Math.floor(Number(seats.value) || 0));
    var multi = count >= Number(buyForm.getAttribute('data-min')) ? Number(buyForm.getAttribute('data-discount')) : 0;
    // Volume steps, biggest first: [{seats, percent}].
    var steps = []; try { steps = JSON.parse(buyForm.getAttribute('data-volume') || '[]'); } catch (e) { steps = []; }
    var step = steps.find(function (v) { return n >= v.seats; });
    var volume = step ? step.percent : 0;
    var usual = count ? multi + volume : 0;
    // The founding offer, while open, is used for the first year when it's bigger than the usual discount.
    var offer = Number(buyForm.getAttribute('data-founding')) || 0;
    var founding = count && offer > usual ? offer : 0;
    var pct = founding || usual;
    var before = sum * n;
    var off = Math.round(before * pct) / 100;
    var parts = [];
    if (multi) parts.push(multi + '% for two or more courses');
    if (volume) parts.push(volume + '% for ' + step.seats + ' or more learners');
    document.getElementById('discount-label').textContent = founding ? 'Founding-customer offer (' + founding + '% off the first year)' : 'Discount (' + parts.join(' + ') + ')';
    document.getElementById('total-label').textContent = founding ? 'Total for the first year' : 'Total per year';
    document.getElementById('renew-pct').textContent = usual + '%';
    document.getElementById('renew-note').hidden = !(founding && usual);
    var full = buyForm.querySelector('input[name=plan][value=full]');
    document.getElementById('kit-bonus').hidden = !(full && full.checked && n >= Number(buyForm.getAttribute('data-kit')));
    document.getElementById('discount-line').hidden = !pct;
    document.getElementById('discount').textContent = '−' + money(off);
    total.textContent = money(before - off);
  }
  if (buyForm && seats && total) {
    // A course page's "Buy this course" link ticks that course.
    var add = new URLSearchParams(location.search).get('add');
    var pick = add && buyForm.querySelector('input[name=plan][value="' + add.replace(/[^a-z-]/g, '') + '"]');
    if (pick) {
      // Ticking a course the Workplace bundle includes means they want it on its own.
      (pick.getAttribute('data-in') || '').split(' ').forEach(function (k) {
        var o = k && buyForm.querySelector('input[name=plan][value="' + k + '"]');
        if (o) o.checked = false;
      });
      pick.checked = true;
    }
    buyForm.addEventListener('change', update);
    seats.addEventListener('input', update);
    update();
    buyForm.addEventListener('submit', function (e) { e.preventDefault(); });
  }

  // Contact form: check the fields, then show the "sent" message.
  var form = document.getElementById('contact-form');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('c-error');
      var name = form.elements.name.value.trim();
      var email = form.elements.email.value.trim();
      var msg = form.elements.message.value.trim();
      var missing = [];
      if (!name) missing.push('your name');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push('a valid email address');
      if (!msg) missing.push('a message');
      if (missing.length) {
        err.textContent = 'Please add ' + missing.join(', ') + '.';
        err.hidden = false;
        return;
      }
      err.hidden = true;
      var button = form.querySelector('button[type=submit]');
      button.disabled = true;
      var body = {};
      ['name', 'email', 'organisation', 'topic', 'learners', 'message', 'website'].forEach(function (k) {
        if (form.elements[k]) body[k] = form.elements[k].value.trim();
      });
      // Our server emails Groundwork and sends the sender a copy.
      fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (out) { if (!r.ok) throw new Error(out.error || ''); }); })
        .then(function () {
          document.getElementById('c-sent-email').textContent = email;
          form.hidden = true;
          var sent = document.getElementById('c-sent');
          sent.hidden = false;
          sent.setAttribute('tabindex', '-1');
          sent.focus();
        })
        .catch(function (x) {
          button.disabled = false;
          err.textContent = x && x.message && !/fetch|JSON/i.test(x.message) ? x.message : 'We couldn\'t send your message just now. Please try again in a few minutes.';
          err.hidden = false;
        });
    });
  }

  // "Tell me when it's ready" forms on coming-soon course pages.
  Array.prototype.forEach.call(document.querySelectorAll('.interest-form'), function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById(f.id + '-error');
      var ok = document.getElementById(f.id + '-ok');
      var email = f.elements.email.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        err.textContent = 'Please add a valid email address.';
        err.hidden = false;
        f.elements.email.focus();
        return;
      }
      err.hidden = true;
      var button = f.querySelector('button[type=submit]');
      button.disabled = true;
      fetch('/api/interest', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, course: f.getAttribute('data-course'), page: location.pathname, website: f.elements.website.value }) })
        .then(function (r) { return r.json().then(function (out) { if (!r.ok) throw new Error(out.error || ''); }); })
        .then(function () {
          ok.textContent = 'Thanks. We\'ll email ' + email + ' when ' + f.getAttribute('data-course') + ' opens.';
          ok.hidden = false;
          f.elements.email.value = '';
        })
        .catch(function (x) {
          button.disabled = false;
          err.textContent = x && x.message && !/fetch|JSON/i.test(x.message) ? x.message : 'We couldn\'t save that just now. Please try again in a few minutes.';
          err.hidden = false;
        });
    });
  });

  // Header: show "My learning" instead of "Log in" when someone is logged in on this device.
  var acct = document.getElementById('nav-account');
  try {
    for (var i = 0; acct && i < localStorage.length; i++) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i))) {
        acct.textContent = 'My learning';
        acct.href = acct.getAttribute('href').replace('login.html', 'my-learning.html');
        break;
      }
    }
  } catch (e) { /* storage blocked: keep "Log in" */ }
})();

// "Print or save as PDF" buttons.
document.querySelectorAll('[data-print]').forEach(function (b) { b.addEventListener('click', function () { window.print(); }); });
