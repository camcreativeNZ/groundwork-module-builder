'use strict';
// Pretend versions of the outside services (login service and database, Stripe, Resend),
// so the whole website can be tested on one computer without real accounts or payments.
// Only the parts the website uses are copied, and only roughly.
const http = require('http');

function standIns() {
  const state = { users: [], teams: [], licences: [], members: [], progress: [], emails: [], checkouts: [], scorm_licences: [], downloads: [], owners: [], notices: [], purchases: [], prices: [], coupons: [] };
  const SECRET = 'sb_secret_stand_in';
  let n = 0;
  const id = function (p) { n++; return p + '-' + n; };

  function session(u) {
    return {
      access_token: 'tok-' + u.id, token_type: 'bearer', expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'ref-' + u.id,
      user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
    };
  }
  function who(req) {
    if (req.headers.apikey === SECRET && !req.headers.authorization) return 'admin';
    const t = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (t === SECRET) return null;   // like Supabase: a non-JWT secret key is refused as a Bearer token
    return state.users.find(function (u) { return 'tok-' + u.id === t; }) || null;
  }
  function planOf(uid) {
    const teams = state.members.filter(function (m) { return m.user_id === uid && m.learner && !m.removed_at; }).map(function (m) { return m.team_id; });
    const live = state.licences.filter(function (l) { return teams.includes(l.team_id) && l.status !== 'cancelled' && new Date(l.renews_at) > new Date(); });
    const out = [];
    live.forEach(function (l) { (l.plans && l.plans.length ? l.plans : [l.plan]).forEach(function (p) { if (!out.includes(p)) out.push(p); }); });
    return out.sort();
  }
  // PostgREST-style filters: ?col=eq.value, ?col=is.null, ?col=in.(a,b)
  function filters(url) {
    const f = [];
    url.searchParams.forEach(function (v, k) {
      if (v.startsWith('eq.')) f.push(function (row) { return String(row[k]) === v.slice(3); });
      else if (v.startsWith('gte.')) f.push(function (row) { return String(row[k]) >= v.slice(4); });
      else if (v === 'is.null') f.push(function (row) { return row[k] === null || row[k] === undefined; });
      else if (v.startsWith('in.(')) { const list = v.slice(4, -1).split(',').map(function (x) { return x.replace(/^"|"$/g, ''); }); f.push(function (row) { return list.includes(String(row[k])); }); }
    });
    return function (row) { return f.every(function (fn) { return fn(row); }); };
  }
  const subs = {};   // Stripe subscriptions: id -> { item, quantity, extra: [more item ids with the same quantity] }
  function sub(id) { subs[id] = subs[id] || { item: 'si_' + id, quantity: 1, extra: [] }; return subs[id]; }
  function subItems(sb) { return [sb.item].concat(sb.extra).map(function (i) { return { id: i, quantity: sb.quantity, current_period_end: Math.floor(Date.now() / 1000) + 365 * 86400 }; }); }

  const server = http.createServer(function (req, res) {
    let body = '';
    req.on('data', function (c) { body += c; });
    req.on('end', function () {
      const url = new URL(req.url, 'http://x');
      const p = url.pathname;
      const send = function (status, data, type) {
        res.writeHead(status, { 'Content-Type': type || 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' });
        res.end(data === undefined ? '' : typeof data === 'string' && type ? data : JSON.stringify(data));
      };
      if (req.method === 'OPTIONS') return send(204);
      const json = function () { try { return JSON.parse(body || '{}'); } catch (e) { return {}; } };
      const me = who(req);

      // ----- Login service -----
      if (p === '/auth/v1/signup') {
        const b = json();
        if (state.users.find(function (u) { return u.email === b.email; })) return send(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
        const u = { id: id('user'), email: b.email, password: b.password };
        state.users.push(u);
        state.members.filter(function (m) { return m.email === u.email && !m.user_id; }).forEach(function (m) { m.user_id = u.id; });
        return send(200, session(u));
      }
      if (p === '/auth/v1/token') {
        const b = json();
        if (url.searchParams.get('grant_type') === 'refresh_token') {
          const u = state.users.find(function (x) { return 'ref-' + x.id === b.refresh_token; });
          return u ? send(200, session(u)) : send(400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
        }
        const u = state.users.find(function (x) { return x.email === b.email && x.password === b.password; });
        return u ? send(200, session(u)) : send(400, { error: 'invalid_grant', error_code: 'invalid_credentials', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      }
      if (p === '/auth/v1/user') {
        if (!me || me === 'admin') return send(401, { msg: 'invalid JWT' });
        if (req.method === 'PUT') { me.password = json().password || me.password; }
        return send(200, session(me).user);
      }
      if (p === '/auth/v1/logout') return send(204);
      if (p === '/auth/v1/recover') return send(200, {});

      // ----- Database -----
      if (p === '/rest/v1/rpc/link_my_invites') {
        if (me && me !== 'admin') state.members.filter(function (m) { return m.email === me.email && !m.user_id && !m.removed_at; }).forEach(function (m) { m.user_id = me.id; });
        return send(204);
      }
      if (p === '/rest/v1/rpc/my_plans') return send(200, me && me !== 'admin' ? planOf(me.id) : []);
      const table = p.startsWith('/rest/v1/') ? p.slice(9) : null;
      if (table && state[table]) {
        const rows = state[table];
        const match = filters(url);
        if (req.method === 'GET') {
          let out = rows.filter(match);
          if (me !== 'admin') {
            if (!me) return send(401, { message: 'no user' });
            if (table === 'progress') out = out.filter(function (r) { return r.user_id === me.id; });
          }
          if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) {
            return out.length === 1 ? send(200, out[0]) : send(406, { code: 'PGRST116', message: 'no rows', details: 'The result contains 0 rows' });
          }
          return send(200, out);
        }
        if (req.method === 'POST') {
          let b = json();
          b = Array.isArray(b) ? b : [b];
          if (me !== 'admin' && (table !== 'progress' || !me || b.some(function (r) { return r.user_id !== me.id; }) || !planOf(me.id).length)) return send(403, { message: 'row rules say no' });
          const made = b.map(function (r) {
            if (table === 'progress') {
              const old = rows.find(function (x) { return x.user_id === r.user_id && x.module_id === r.module_id; });
              if (old) return Object.assign(old, r);
            }
            const now = new Date().toISOString();
            const defaults = { downloads: { at: now }, notices: { sent_at: now }, teams: { created_at: now }, members: { invited_at: now, removed_at: null } }[table] || {};
            const row = Object.assign({ id: id(table) }, defaults, r);
            rows.push(row);
            return row;
          });
          // Like Supabase: "return=minimal" means an empty answer.
          if (/return=minimal/.test(req.headers.prefer || '')) return send(201);
          return send(201, made);
        }
        if (req.method === 'PATCH') {
          if (me !== 'admin') return send(403, { message: 'row rules say no' });
          const b = json();
          rows.filter(match).forEach(function (r) { Object.assign(r, b); });
          return send(204);
        }
      }

      // ----- Stripe -----
      if (p === '/stripe/checkout/sessions' && req.method === 'POST') {
        const form = Object.fromEntries(new URLSearchParams(body));
        const s = { id: id('cs'), form: form, url: 'http://127.0.0.1:' + server.address().port + '/stripe/pay' };
        state.checkouts.push(s);
        return send(200, { id: s.id, url: s.url });
      }
      if (p.startsWith('/stripe/subscriptions/')) {
        const sid = p.split('/').pop();
        const sb = sub(sid);
        if (req.method === 'POST') {
          const form = Object.fromEntries(new URLSearchParams(body));
          state.stripeUpdates = (state.stripeUpdates || []).concat([form]);
          const ids = [sb.item].concat(sb.extra);
          // Like Stripe: every item listed must belong to the subscription. Our server lists them all.
          for (let i = 0; form['items[' + i + '][id]'] !== undefined; i++) {
            if (!ids.includes(form['items[' + i + '][id]'])) return send(400, { error: { message: 'No such item' } });
            if (form['items[' + i + '][quantity]'] !== form['items[0][quantity]']) return send(400, { error: { message: 'stand-in expects the same quantity on every item' } });
          }
          if (form['items[0][id]'] !== undefined) {
            if (form['items[' + ids.length + '][id]'] !== undefined || form['items[' + (ids.length - 1) + '][id]'] === undefined) return send(400, { error: { message: 'stand-in expects every item' } });
            sb.quantity = Number(form['items[0][quantity]']);
          }
        }
        return send(200, { id: sid, status: 'active', items: { data: subItems(sb) } });
      }
      if (p === '/stripe/invoices/create_preview' && req.method === 'POST') {
        const form = Object.fromEntries(new URLSearchParams(body));
        const sb = sub(form.subscription);
        const extra = Number(form['subscription_details[items][0][quantity]']) - sb.quantity;
        const count = [sb.item].concat(sb.extra).length;
        return send(200, { amount_due: extra * 3000 * count, currency: 'usd' });   // pretend part-year price: US$30 a seat per course
      }
      // Prices found by lookup key, or made; coupons fetched by id, or made.
      if (p === '/stripe/prices' && req.method === 'GET') {
        const key = url.searchParams.get('lookup_keys[]');
        return send(200, { data: state.prices.filter(function (x) { return x.lookup_key === key; }) });
      }
      if (p === '/stripe/prices' && req.method === 'POST') {
        const form = Object.fromEntries(new URLSearchParams(body));
        const pr = Object.assign({ id: 'price_' + form.lookup_key }, form);
        state.prices.push(pr);
        return send(200, pr);
      }
      if (p.startsWith('/stripe/coupons/') && req.method === 'GET') {
        const c = state.coupons.find(function (x) { return x.id === p.split('/').pop(); });
        return c ? send(200, c) : send(404, { error: { message: 'No such coupon' } });
      }
      if (p === '/stripe/coupons' && req.method === 'POST') {
        const form = Object.fromEntries(new URLSearchParams(body));
        form.valid = true;
        state.coupons.push(form);
        return send(200, form);
      }
      if (p === '/stripe/pay') return send(200, '<!doctype html><title>Stand-in payment page</title><h1>Stand-in payment page</h1>', 'text/html');

      // ----- Email -----
      if (p === '/resend/emails' && req.method === 'POST') {
        const m = json();
        if (state.emailOnlyTo && m.to !== state.emailOnlyTo) return send(403, { statusCode: 403, name: 'validation_error', message: 'You can only send testing emails to your own email address.' });
        state.emails.push(m);
        return send(200, { id: id('email') });
      }
      if (p === '/resend/emails/batch' && req.method === 'POST') {
        const list = json();
        if (!Array.isArray(list) || list.length > 100) return send(422, { message: 'batch of 1 to 100 only' });
        // Like Resend before a domain is verified: only the account owner's address can receive email.
        if (state.emailOnlyTo && list.some(function (m) { return m.to !== state.emailOnlyTo; })) {
          return send(403, { statusCode: 403, name: 'validation_error', message: 'You can only send testing emails to your own email address (' + state.emailOnlyTo + ').' });
        }
        list.forEach(function (m) { state.emails.push(m); });
        return send(200, { data: list.map(function () { return { id: id('email') }; }) });
      }

      send(404, { error: 'stand-in does not know ' + req.method + ' ' + p });
    });
  });
  return { server, state, SECRET, planOf, subs, sub };
}

module.exports = { standIns };
