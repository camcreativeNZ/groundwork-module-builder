// The Owner page's server side: only for Groundwork itself (people listed in the owners table).
//
//   GET  /api/owner/me               { owner: true|false } for the signed-in person
//   GET  /api/owner                  every customer: teams, plans, seats, SCORM licences, renewals, activity
//   POST /api/owner/scorm            switch on or change a team's SCORM licence (or set up a new team for one)
//   POST /api/owner/notify           email SCORM customers about the newest release ({ check: true } to preview)

import { json, EMAIL_RE } from './lib.js';

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function owner(request, env, url, t) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await t.getUser(env, token);
  if (!user) return json({ error: 'Please log in again.' }, 401);
  const ok = await t.db(env, 'owners?user_id=eq.' + encodeURIComponent(user.id) + '&select=user_id', 'GET');
  if (url.pathname === '/api/owner/me') return json({ owner: ok.length > 0 });       // My learning asks, to show the link
  if (!ok.length) return json({ error: 'This page is only for Groundwork staff.' }, 403);
  const ctx = { env, t, user, url };
  const body = request.method === 'POST' ? await request.json().catch(function () { return {}; }) : {};
  if (url.pathname === '/api/owner' && request.method === 'GET') return json(await overview(ctx));
  if (url.pathname === '/api/owner/scorm' && request.method === 'POST') return scorm(ctx, body);
  if (url.pathname === '/api/owner/notify' && request.method === 'POST') return notify(ctx, body);
  return json({ error: 'Not found' }, 404);
}

function today() { return new Date().toISOString().slice(0, 10); }

async function overview(ctx) {
  const { env, t } = ctx;
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [teams, licences, members, scorm, recent] = await Promise.all([
    t.db(env, 'teams?select=id,name,created_at&order=created_at.desc', 'GET'),
    t.db(env, 'licences?select=team_id,plan,plans,seats,status,renews_at', 'GET'),
    t.db(env, 'members?removed_at=is.null&select=team_id,email,role,learner,user_id', 'GET'),
    t.db(env, 'scorm_licences?select=team_id,starts_on,ends_on,staff_limit,note&order=ends_on.desc', 'GET'),
    t.db(env, 'progress?updated_at=gte.' + encodeURIComponent(since) + '&select=user_id', 'GET')
  ]);
  const day = today();
  const soon = new Date(Date.now() + 60 * 86400000).toISOString();
  const list = teams.map(function (tm) {
    const lic = licences.filter(function (l) { return l.team_id === tm.id; }).sort(function (a, b) { return a.renews_at < b.renews_at ? 1 : -1; })[0] || null;
    const sc = scorm.find(function (s) { return s.team_id === tm.id; }) || null;
    const mine = members.filter(function (m) { return m.team_id === tm.id; });
    return {
      id: tm.id, name: tm.name, created_at: tm.created_at,
      admins: mine.filter(function (m) { return m.role === 'admin'; }).map(function (m) { return m.email; }),
      web: lic ? { plan: lic.plan, plans: lic.plans && lic.plans.length ? lic.plans : [lic.plan], seats: lic.seats, status: lic.status, renews_at: lic.renews_at, used: mine.filter(function (m) { return m.learner; }).length } : null,
      scorm: sc ? Object.assign({ active: sc.starts_on <= day && day <= sc.ends_on }, sc) : null
    };
  });
  const renewals = [];
  list.forEach(function (tm) {
    if (tm.web && tm.web.status !== 'cancelled' && tm.web.renews_at <= soon && tm.web.renews_at >= new Date().toISOString()) renewals.push({ team: tm.name, what: 'Web seats (' + tm.web.seats + ')', date: tm.web.renews_at.slice(0, 10), admins: tm.admins });
    if (tm.scorm && tm.scorm.ends_on <= soon.slice(0, 10) && tm.scorm.ends_on >= day) renewals.push({ team: tm.name, what: 'SCORM licence', date: tm.scorm.ends_on, admins: tm.admins });
  });
  renewals.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  return {
    teams: list, renewals,
    totals: {
      teams: list.length,
      seats: list.reduce(function (n, tm) { return n + (tm.web && tm.web.status !== 'cancelled' ? tm.web.seats : 0); }, 0),
      scorm: list.filter(function (tm) { return tm.scorm && tm.scorm.active; }).length,
      activeLearners: new Set(recent.map(function (r) { return r.user_id; })).size
    }
  };
}

// Switch on or change a SCORM licence. Either { team } for an existing team, or { email, teamName } to set up
// a new team whose admin is that person (they are linked when they sign up or log in with that email).
async function scorm(ctx, b) {
  const { env, t } = ctx;
  const starts = String(b.starts_on || ''), ends = String(b.ends_on || '');
  const staff = Math.floor(Number(b.staff_limit));
  if (!DAY_RE.test(starts) || !DAY_RE.test(ends) || ends < starts) return json({ error: 'Choose a start date and an end date after it.' }, 400);
  if (!(staff >= 1 && staff <= 1000000)) return json({ error: 'Enter the number of staff the licence covers.' }, 400);
  const note = String(b.note || '').trim().slice(0, 300) || null;

  let teamId = String(b.team || '');
  if (teamId) {
    if (!ID_RE.test(teamId) || !(await t.db(env, 'teams?id=eq.' + encodeURIComponent(teamId) + '&select=id', 'GET')).length) return json({ error: 'That team doesn\'t exist.' }, 404);
  } else {
    const email = String(b.email || '').trim().toLowerCase();
    const name = String(b.teamName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!EMAIL_RE.test(email) || !name) return json({ error: 'Enter the organisation\'s name and their admin\'s email address.' }, 400);
    const team = (await t.db(env, 'teams', 'POST', { name, created_by: ctx.user.id }))[0];
    teamId = team.id;
    // The admin manages the team and downloads packages; they take no web seat (there may be no web plan).
    await t.db(env, 'members', 'POST', { team_id: teamId, email, role: 'admin', learner: false }, 'return=minimal');
  }
  const q = encodeURIComponent(teamId);
  const existing = await t.db(env, 'scorm_licences?team_id=eq.' + q + '&select=id', 'GET');
  const row = { starts_on: starts, ends_on: ends, staff_limit: staff, note };
  if (existing.length) await t.db(env, 'scorm_licences?team_id=eq.' + q, 'PATCH', row, 'return=minimal');
  else await t.db(env, 'scorm_licences', 'POST', Object.assign({ team_id: teamId }, row), 'return=minimal');
  return json({ ok: true, team: teamId });
}

// Email the newest release notes to every admin of a team with an active SCORM licence. Each release is sent once.
async function notify(ctx, b) {
  const { env, t } = ctx;
  const r = await env.ASSETS.fetch(new Request(new URL('/scorm-files/index.json', ctx.url).toString()));
  const index = r.ok ? await r.json() : { releases: [] };
  const release = index.releases[0];
  if (!release) return json({ error: 'There are no release notes to send.' }, 404);
  const sent = await t.db(env, 'notices?release=eq.' + encodeURIComponent(release.id) + '&select=sent_at,sent_to', 'GET');
  const day = today();
  const scorm = (await t.db(env, 'scorm_licences?select=team_id,starts_on,ends_on', 'GET')).filter(function (s) { return s.starts_on <= day && day <= s.ends_on; });
  const ids = scorm.map(function (s) { return s.team_id; }).filter(function (x) { return ID_RE.test(x); });
  const admins = ids.length ? await t.db(env, 'members?team_id=in.(' + ids.join(',') + ')&role=eq.admin&removed_at=is.null&select=email', 'GET') : [];
  const to = Array.from(new Set(admins.map(function (a) { return a.email.toLowerCase(); })));
  const changed = release.modules === 'all' ? 'all modules' : release.modules.join(', ');
  if (b.check) return json({ release, recipients: to.length, changed, sent: sent[0] || null });
  if (sent.length) return json({ error: 'This update notice was already sent on ' + sent[0].sent_at.slice(0, 10) + '.' }, 409);
  if (!to.length) return json({ error: 'No one has an active SCORM licence yet, so there is no one to email.' }, 400);

  const text = [
    'Hello,',
    '',
    'We have updated Groundwork AI Training modules (' + changed + ').',
    '',
    'What has changed:',
    release.notes.map(function (n) { return '- ' + n; }).join('\n'),
    '',
    'To get the new SCORM packages, log in and open the Team page:',
    env.SITE_URL + '/team.html',
    '',
    'Modules that have changed since your last download are marked "Updated". Replace those packages in your LMS. Learner records for unchanged modules are not affected.',
    '',
    'Groundwork AI Training'
  ].join('\n');
  let emailed = 0;
  const failed = [];
  for (let i = 0; i < to.length; i += 100) {
    const res = await t.sendEmails(env, to.slice(i, i + 100).map(function (e) { return { to: e, subject: 'Groundwork AI Training: module updates', text }; }));
    emailed += res.sent;
    res.failed.forEach(function (f) { failed.push(f); });
  }
  if (failed.length) console.error('Update notice not sent to ' + failed.length + ': ' + failed[0].reason);
  const why = failed.length ? ' Not sent to ' + failed.map(function (f) { return f.to; }).slice(0, 10).join(', ') + '. The email service said: ' + failed[0].reason.slice(0, 300) : '';
  if (!emailed) {
    // Nothing went, so the notice isn't marked as sent and can be tried again.
    return json({ error: 'The email service wouldn\'t send the notice.' + why + (env.EMAIL_FROM && /resend\.dev/.test(env.EMAIL_FROM) ? ' Until our domain is set up, the email service only sends to the address its account was created with.' : '') }, 502);
  }
  await t.db(env, 'notices', 'POST', { release: release.id, sent_to: emailed }, 'return=minimal');
  return json({ ok: true, emailed, partly: failed.length ? why.trim() : '' });
}
