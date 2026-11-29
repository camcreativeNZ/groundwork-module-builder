// Small pure helpers for the website server, kept separate so they can be tested.

// Which modules a plan opens. Foundations opens F1 to F8; the full suite opens everything, including
// AI at Work Essentials (W1 to W10).
export function planAllows(plan, moduleId) {
  if (!/^[FPAMLW]\d{1,2}$/.test(moduleId || '')) return false;
  if (plan === 'full') return true;
  if (plan === 'foundations') return moduleId.charAt(0) === 'F';
  return false;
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
