// Small pure helpers for the website server, kept separate so they can be tested.

import { PLANS, PLAN_ORDER, MULTI_DISCOUNT, volumePercent } from './plans.mjs';
export { PLANS, PLAN_ORDER, MULTI_DISCOUNT, volumePercent };

// Which modules a person's plans open. `plans` is one plan key or a list of them (someone can hold
// several courses). Foundations opens F1 to F8; the full suite opens everything except Building with Claude.
export function planAllows(plans, moduleId) {
  if (!/^[A-Z]\d{1,2}$/.test(moduleId || '')) return false;
  const list = Array.isArray(plans) ? plans : plans ? [plans] : [];
  return list.some(function (k) { return PLANS[k] && new RegExp(PLANS[k].modules).test(moduleId); });
}

// Tidies a list of plan keys someone wants to buy: drops unknown and repeated keys, and anything the full
// suite already includes when the full suite is in the list. Returns { plans, discount } where discount is
// the percentage off (the multi-course discount) or 0.
export function cart(keys) {
  // Only the courses shown at checkout (PLAN_ORDER): a school licence is bought on its own.
  let list = (Array.isArray(keys) ? keys : []).map(String).filter(function (k, i, a) { return PLAN_ORDER.includes(k) && a.indexOf(k) === i; });
  // Drop a course that another course in the list already includes (the bundle includes most courses;
  // Using Claude at work includes Foundations).
  list = list.filter(function (k) { return !list.some(function (o) { return o !== k && (PLANS[o].includes || []).includes(k); }); });
  list.sort(function (a, b) { return PLAN_ORDER.indexOf(a) - PLAN_ORDER.indexOf(b); });
  return { plans: list, discount: list.length >= MULTI_DISCOUNT.minCourses ? MULTI_DISCOUNT.percent : 0 };
}

// The yearly price in US dollars for some seats on a tidied list of plans, after any discount.
// The discount (as a percentage) is the multi-course discount plus any volume discount for the seats.
export function cartTotal(plans, seats) {
  const c = cart(plans);
  const pct = c.discount + volumePercent(seats);
  const full = c.plans.reduce(function (t, k) { return t + PLANS[k].price; }, 0) * seats;
  return { before: Math.round(full * 100) / 100, discount: pct, total: Math.round(full * (100 - pct)) / 100 };
}

export function readCookie(header, name) {
  if (!header) return null;
  const parts = header.split(/;\s*/);
  for (const p of parts) {
    const i = p.indexOf('=');
    if (i > 0 && p.slice(0, i) === name) return decodeURIComponent(p.slice(i + 1));
  }
  return null;
}

export function json(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
}

// Checks Stripe's signature header (t=...,v1=...) with the webhook secret. Rejects events older than 5 minutes.
export async function verifyStripeSignature(payload, header, secret, now) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map(function (kv) { const i = kv.indexOf('='); return [kv.slice(0, i), kv.slice(i + 1)]; }));
  const t = Number(parts.t);
  const v1s = header.split(',').filter(function (kv) { return kv.startsWith('v1='); }).map(function (kv) { return kv.slice(3); });
  if (!t || !v1s.length) return false;
  const seconds = Math.floor((now || Date.now()) / 1000);
  if (Math.abs(seconds - t) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(t + '.' + payload));
  const hex = Array.from(new Uint8Array(sig)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  return v1s.some(function (v) { return timingSafeEqual(v, hex); });
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ---------- Team admin helpers ----------

export const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
export const MAX_INVITES = 1000;

// Checks a list of people to invite (from the invite box or an uploaded spreadsheet) against the team.
// Nothing is changed here: it only says which rows are ready and which have a problem.
//   people:  [{ email, name }] in the order they were given
//   members: the team's current member rows (including removed ones)
//   free:    seats not yet taken
export function checkInvites(people, members, free) {
  const active = new Set();
  const removed = new Set();
  (members || []).forEach(function (m) { (m.removed_at ? removed : active).add(String(m.email).toLowerCase()); });
  const seen = new Set();
  const rows = (people || []).slice(0, MAX_INVITES).map(function (p, i) {
    const email = String((p && p.email) || '').trim().toLowerCase().slice(0, 200);
    const name = String((p && p.name) || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const row = { line: i + 1, email, name, ok: false, problem: null };
    if (!email) row.problem = 'No email address';
    else if (!EMAIL_RE.test(email)) row.problem = 'Email address looks wrong';
    else if (seen.has(email)) row.problem = 'Listed more than once';
    else if (active.has(email)) row.problem = 'Already on the team';
    else { row.ok = true; if (removed.has(email)) row.returning = true; }
    if (email) seen.add(email);
    return row;
  });
  const ready = rows.filter(function (r) { return r.ok; }).length;
  return {
    rows, ready, problems: rows.length - ready, free: Math.max(0, free),
    needMore: Math.max(0, ready - Math.max(0, free)),
    tooMany: (people || []).length > MAX_INVITES
  };
}

// One person's progress through the modules their team's plan opens.
export function memberProgress(rows, moduleIds) {
  const inPlan = new Set(moduleIds);
  let completed = 0, started = 0, last = null;
  (rows || []).forEach(function (r) {
    if (!inPlan.has(r.module_id)) return;
    started++;
    if (r.status === 'completed') completed++;
    if (r.updated_at && (!last || r.updated_at > last)) last = r.updated_at;
  });
  const total = moduleIds.length;
  return { completed, started, total, percent: total ? Math.round(completed / total * 100) : 0, last };
}

// A spreadsheet cell, safe to open in Excel: quoted, and never read as a formula.
export function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) || s !== s.trim() ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export function toCsv(rows) {
  return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
}
