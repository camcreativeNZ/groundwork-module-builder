// Team admin: the Team page's server side. Only a team's admins can use these, and every change is
// checked here with the database's secret key, so the browser can't skip the rules.
//
//   GET  /api/team?team=ID          the dashboard: seats, people and progress
//   GET  /api/team/progress.csv     the same progress as a spreadsheet
//   POST /api/team/invite           check a list of people ({ check: true }), or invite them
//   POST /api/team/remove           remove someone (their seat is freed; their past progress is kept)
//   POST /api/team/role             make someone an admin, or a learner again
//   POST /api/team/settings         rename the team, or choose whether the admin takes a seat
//   POST /api/team/seats            price extra seats ({ check: true }), or buy them
//   GET  /api/team/report           everyone's module-by-module progress, for the Reports page
//   GET  /api/team/scorm            the SCORM downloads list (teams with a SCORM licence only)
//   GET  /api/team/scorm/file?f=    one SCORM package (each download is logged)

import { json, planAllows, checkInvites, memberProgress, toCsv, EMAIL_RE, PLANS, MULTI_DISCOUNT, volumePercent } from './lib.js';

// Database ids (uuids). Kept to letters, numbers and dashes so they are safe inside a database query.
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export async function team(request, env, url, t) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await t.getUser(env, token);
  if (!user) return json({ error: 'Please log in again.' }, 401);

  // Every team this person administers.
  const mine = await t.db(env, 'members?user_id=eq.' + encodeURIComponent(user.id) + '&role=eq.admin&removed_at=is.null&select=team_id,email,name', 'GET');
  if (!mine.length) return json({ error: 'Only team admins can see this page.' }, 403);

  const body = request.method === 'POST' ? await request.json().catch(function () { return {}; }) : {};
  const wanted = String(body.team || url.searchParams.get('team') || mine[0].team_id);
  const me = mine.find(function (m) { return m.team_id === wanted; });
  if (!me || !ID_RE.test(wanted)) return json({ error: 'You aren\'t an admin of that team.' }, 403);
  const teamId = wanted;
  const q = encodeURIComponent(teamId);

  const [teams, licences, members] = await Promise.all([
    t.db(env, 'teams?id=in.(' + mine.map(function (m) { return m.team_id; }).filter(function (x) { return ID_RE.test(x); }).join(',') + ')&select=id,name', 'GET'),
    t.db(env, 'licences?team_id=eq.' + q + '&select=plan,plans,seats,status,renews_at,stripe_subscription&order=created_at.desc&limit=1', 'GET'),
    t.db(env, 'members?team_id=eq.' + q + '&select=email,name,user_id,role,learner,invited_at,removed_at&order=invited_at.asc', 'GET')
  ]);
  const licence = licences[0] || null;
  // A licence covers one or more plans (older licences have only `plan`).
  if (licence) licence.plans = Array.isArray(licence.plans) && licence.plans.length ? licence.plans : [licence.plan];
  const active = members.filter(function (m) { return !m.removed_at; });
  const used = active.filter(function (m) { return m.learner; }).length;
  const seats = licence ? licence.seats : 0;
  const open = licence && licence.status !== 'cancelled' && new Date(licence.renews_at) > new Date();
  const ctx = { env, t, user, me, teamId, q, teams, licence, members, active, used, seats, open, url };
  const path = url.pathname;

  if (path === '/api/team' && request.method === 'GET') return json(await dashboard(ctx));
  if (path === '/api/team/progress.csv' && request.method === 'GET') return progressCsv(ctx);
  if (path === '/api/team/report' && request.method === 'GET') return json(await report(ctx));
  if (path === '/api/team/scorm' && request.method === 'GET') return scormList(ctx);
  if (path === '/api/team/scorm/file' && request.method === 'GET') return scormFile(ctx);
  if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
  if (path === '/api/team/invite') return invite(ctx, body);
  if (path === '/api/team/remove') return remove(ctx, body);
  if (path === '/api/team/role') return role(ctx, body);
  if (path === '/api/team/settings') return settings(ctx, body);
  if (path === '/api/team/seats') return addSeats(ctx, body);
  return json({ error: 'Not found' }, 404);
}

// ---------- Dashboard ----------

// The modules the site was built with (a small public file made by the build).
async function moduleList(ctx) {
  const r = await ctx.env.ASSETS.fetch(new Request(new URL('/catalogue.json', ctx.url).toString()));
  return r.ok ? r.json() : [];
}
async function moduleIds(ctx) {
  return (await moduleList(ctx)).map(function (m) { return m.id; });
}

async function progressRows(ctx, ids, select) {
  const out = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100).filter(function (x) { return ID_RE.test(x); });
    if (!chunk.length) continue;
    const rows = await ctx.t.db(ctx.env, 'progress?user_id=in.(' + chunk.join(',') + ')&select=' + select, 'GET');
    rows.forEach(function (r) { (out[r.user_id] = out[r.user_id] || []).push(r); });
  }
  return out;
}
function progressByUser(ctx, ids) { return progressRows(ctx, ids, 'user_id,module_id,status,updated_at'); }

async function people(ctx) {
  const all = await moduleIds(ctx);
  const plan = ctx.licence ? ctx.licence.plans : null;
  const inPlan = all.filter(function (id) { return planAllows(plan, id); });
  const ids = ctx.active.map(function (m) { return m.user_id; }).filter(Boolean);
  const prog = await progressByUser(ctx, ids);
  return ctx.active.map(function (m) {
    const p = memberProgress(m.user_id ? prog[m.user_id] : [], inPlan);
    return {
      email: m.email, name: m.name || '', role: m.role, learner: m.learner, you: m.user_id === ctx.user.id,
      status: !m.user_id ? 'invited' : !m.learner ? 'no-seat' : p.completed && p.completed === p.total ? 'finished' : p.started ? 'started' : 'joined',
      invited_at: m.invited_at, completed: p.completed, started: p.started, total: p.total, percent: p.percent, last: p.last
    };
  });
}

async function dashboard(ctx) {
  const list = await people(ctx);
  const learners = list.filter(function (p) { return p.learner; });
  const summary = {
    seats: ctx.seats, used: ctx.used, free: Math.max(0, ctx.seats - ctx.used),
    invited: list.filter(function (p) { return p.status === 'invited'; }).length,
    started: learners.filter(function (p) { return p.started > 0; }).length,
    finished: learners.filter(function (p) { return p.status === 'finished'; }).length,
    average: learners.length ? Math.round(learners.reduce(function (s, p) { return s + p.percent; }, 0) / learners.length) : 0,
    notStarted: learners.filter(function (p) { return !p.started; }).map(function (p) { return p.name || p.email; })
  };
  const scorm = await scormLicence(ctx);
  return {
    scorm: scorm ? { active: scorm.active, starts_on: scorm.starts_on, ends_on: scorm.ends_on, staff_limit: scorm.staff_limit } : null,
    team: { id: ctx.teamId, name: (ctx.teams.find(function (x) { return x.id === ctx.teamId; }) || {}).name || 'My team' },
    teams: ctx.teams.map(function (x) { return { id: x.id, name: x.name }; }),
    licence: ctx.licence ? { plan: ctx.licence.plan, plans: ctx.licence.plans, seats: ctx.licence.seats, status: ctx.licence.status, renews_at: ctx.licence.renews_at, open: ctx.open } : null,
    summary, people: list
  };
}

async function progressCsv(ctx) {
  const list = await people(ctx);
  const STATUS = { invited: 'Invited, not joined yet', 'no-seat': 'Admin only (no seat)', finished: 'Finished', started: 'In progress', joined: 'Joined, not started' };
  const rows = [['Name', 'Email', 'Role', 'Status', 'Modules completed', 'Modules in plan', 'Progress (%)', 'Last activity']];
  list.forEach(function (p) {
    const counts = p.learner && p.status !== 'invited';
    rows.push([p.name, p.email, p.role === 'admin' ? 'Admin' : 'Learner', STATUS[p.status], counts ? p.completed : '', counts ? p.total : '',
      counts ? p.percent : '', p.last ? p.last.slice(0, 10) : '']);
  });
  return new Response('﻿' + toCsv(rows), { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store',
    'Content-Disposition': 'attachment; filename="team-progress-' + new Date().toISOString().slice(0, 10) + '.csv"'
  } });
}

// ---------- Inviting ----------

async function invite(ctx, body) {
  const { env, t } = ctx;
  if (!ctx.open) return json({ error: 'Your subscription isn\'t active, so you can\'t invite people right now.' }, 409);
  const result = checkInvites(Array.isArray(body.people) ? body.people : [], ctx.members, ctx.seats - ctx.used);
  if (result.tooMany) return json(Object.assign({ error: 'Please invite up to 1,000 people at a time.' }, result), 400);
  if (body.check) return json(result);
  if (!result.ready) return json(Object.assign({ error: 'There\'s no one ready to invite. Check the list and try again.' }, result), 400);
  if (result.needMore) return json(Object.assign({ error: 'You need ' + result.needMore + ' more ' + (result.needMore === 1 ? 'seat' : 'seats') + ' to invite everyone on this list.' }, result), 409);

  const ready = result.rows.filter(function (r) { return r.ok; });
  const now = new Date().toISOString();
  const fresh = ready.filter(function (r) { return !r.returning; });
  if (fresh.length) {
    await t.db(env, 'members', 'POST', fresh.map(function (r) {
      return { team_id: ctx.teamId, email: r.email, name: r.name || null, role: 'learner', learner: true, invited_at: now };
    }), 'return=minimal');
  }
  for (const r of ready.filter(function (x) { return x.returning; })) {
    await t.db(env, 'members?team_id=eq.' + ctx.q + '&email=eq.' + encodeURIComponent(r.email), 'PATCH',
      { removed_at: null, role: 'learner', learner: true, invited_at: now, name: r.name || null }, 'return=minimal');
  }

  // The invitation emails, up to 100 in each request to the email service.
  const teamName = (ctx.teams.find(function (x) { return x.id === ctx.teamId; }) || {}).name || 'your organisation';
  const from = ctx.me.name || ctx.me.email || ctx.user.email;
  let emailed = 0, emailProblem = false;
  for (let i = 0; i < ready.length; i += 100) {
    const batch = ready.slice(i, i + 100).map(function (r) { return inviteEmail(env, r, from, teamName); });
    const res = await t.sendEmails(env, batch);
    emailed += res.sent;
    if (res.failed.length) { emailProblem = true; console.error('Invite emails not sent: ' + res.failed.length + ', ' + res.failed[0].reason); }
  }
  return json({ invited: ready.length, emailed, emailProblem, skipped: result.problems });
}

function inviteEmail(env, r, from, teamName) {
  const site = env.SITE_URL;
  return {
    to: r.email,
    subject: 'You have been given a place on Groundwork AI Training',
    text: [
      'Hello' + (r.name ? ' ' + r.name : '') + ',',
      '',
      from + ' has given you a place on Groundwork AI Training for ' + teamName + '.',
      '',
      'To start, create your account using this email address (' + r.email + '):',
      site + '/signup.html',
      '',
      'If you already have an account with this email address, log in and your modules will be ready:',
      site + '/login.html',
      '',
      'If you were not expecting this invitation, you can ignore this email.',
      '',
      'Groundwork AI Training'
    ].join('\n')
  };
}

// ---------- Removing people and changing roles ----------

function findActive(ctx, email) {
  const e = String(email || '').trim().toLowerCase();
  return EMAIL_RE.test(e) ? ctx.active.find(function (m) { return m.email.toLowerCase() === e; }) : null;
}

// Remove one person ({ email }) or several at once ({ emails: [...] }).
async function remove(ctx, body) {
  const asked = Array.isArray(body.emails) ? body.emails.slice(0, 1000) : [body.email];
  const found = asked.map(function (e) { return findActive(ctx, e); });
  if (!asked.length || found.some(function (m) { return !m; })) return json({ error: 'Someone on that list isn\'t on the team. Refresh the page and try again.' }, 404);
  if (found.some(function (m) { return m.user_id === ctx.user.id; })) return json({ error: 'You can\'t remove yourself. Ask another admin to do it.' }, 400);
  const emails = Array.from(new Set(found.map(function (m) { return m.email; })));
  const now = new Date().toISOString();
  for (let i = 0; i < emails.length; i += 100) {
    // Emails were checked against the team list above, so they hold no quotes or commas.
    const list = emails.slice(i, i + 100).map(function (e) { return '"' + e + '"'; }).join(',');
    await ctx.t.db(ctx.env, 'members?team_id=eq.' + ctx.q + '&email=in.(' + encodeURIComponent(list) + ')', 'PATCH', { removed_at: now }, 'return=minimal');
  }
  return json({ ok: true, removed: emails.length });
}

async function role(ctx, body) {
  const m = findActive(ctx, body.email);
  const to = body.role === 'admin' ? 'admin' : body.role === 'learner' ? 'learner' : null;
  if (!m || !to) return json({ error: 'That person isn\'t on the team.' }, 404);
  if (m.user_id === ctx.user.id) return json({ error: 'You can\'t change your own role. Ask another admin to do it.' }, 400);
  const patch = { role: to };
  if (to === 'learner' && !m.learner) {
    if (ctx.used >= ctx.seats) return json({ error: 'There are no free seats for this person to become a learner. Add a seat first.' }, 409);
    patch.learner = true;
  }
  await ctx.t.db(ctx.env, 'members?team_id=eq.' + ctx.q + '&email=eq.' + encodeURIComponent(m.email), 'PATCH', patch, 'return=minimal');
  return json({ ok: true });
}

async function settings(ctx, body) {
  if (typeof body.name === 'string') {
    const name = body.name.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) return json({ error: 'Please give the team a name.' }, 400);
    await ctx.t.db(ctx.env, 'teams?id=eq.' + ctx.q, 'PATCH', { name }, 'return=minimal');
  }
  if (typeof body.adminSeat === 'boolean') {
    const self = ctx.active.find(function (m) { return m.user_id === ctx.user.id; });
    if (body.adminSeat && !self.learner && ctx.used >= ctx.seats) return json({ error: 'All your seats are taken. Add a seat first, or remove someone.' }, 409);
    await ctx.t.db(ctx.env, 'members?team_id=eq.' + ctx.q + '&email=eq.' + encodeURIComponent(self.email), 'PATCH', { learner: body.adminSeat }, 'return=minimal');
  }
  return json({ ok: true });
}

// ---------- Buying more seats ----------
// The extra seats are added to the same Stripe subscription. Stripe charges the part of the year that's
// left straight away, and the new total renews on the usual date. Seats can only go down at renewal.

async function addSeats(ctx, body) {
  const { env, t } = ctx;
  const add = Math.floor(Number(body.add));
  if (!ctx.open || !ctx.licence.stripe_subscription) return json({ error: 'Your subscription isn\'t active, so seats can\'t be added right now.' }, 409);
  if (!(add >= 1)) return json({ error: 'Choose how many seats to add.' }, 400);
  if ((ctx.licence.plans || []).some(function (k) { return PLANS[k] && PLANS[k].school; })) return json({ error: 'A school licence covers up to ' + PLANS['educators-school'].staff + ' staff. For more, please contact us.' }, 400);
  if (ctx.seats + add > 499) return json({ error: 'Teams of 500 or more are priced by quote. Please contact us.' }, 400);
  const subId = ctx.licence.stripe_subscription;
  const sub = await t.stripe(env, 'GET', 'subscriptions/' + encodeURIComponent(subId));
  // One item per course, all with the same number of seats, so every item goes up together.
  const items = (sub.items && sub.items.data) || [];
  if (!items.length) return json({ error: 'We couldn\'t find your subscription. Please contact us.' }, 502);
  const total = items[0].quantity + add;
  const each = function (prefix) {
    const f = {};
    items.forEach(function (it, i) { f[prefix + '[' + i + '][id]'] = it.id; f[prefix + '[' + i + '][quantity]'] = String(total); });
    return f;
  };

  if (body.check) {
    // Ask Stripe what it would charge today. If it can't say, the page explains the charge in words.
    try {
      const inv = await t.stripe(env, 'POST', 'invoices/create_preview', Object.assign({
        subscription: subId,
        'subscription_details[proration_behavior]': 'always_invoice'
      }, each('subscription_details[items]')));
      return json({ add, total, amount: inv.amount_due, currency: inv.currency });
    } catch (e) {
      console.error('Stripe preview: ' + e.message);
      return json({ add, total, amount: null });
    }
  }

  // Passing 100 or 250 learners moves the team up a volume step: the bigger discount applies from now on,
  // to the extra seats too.
  const step = {};
  if (volumePercent(total) > volumePercent(items[0].quantity)) {
    const multi = (ctx.licence.plans || []).length >= MULTI_DISCOUNT.minCourses ? MULTI_DISCOUNT.percent : 0;
    step['discounts[0][coupon]'] = await t.discountCoupon(env, multi + volumePercent(total));
  }
  let updated;
  try {
    updated = await t.stripe(env, 'POST', 'subscriptions/' + encodeURIComponent(subId), Object.assign({
      proration_behavior: 'always_invoice',
      payment_behavior: 'pending_if_incomplete'
    }, each('items'), step));
  } catch (e) {
    console.error('Stripe seats: ' + e.message);
    return json({ error: 'The payment for the extra seats didn\'t go through. Please check the card on your account and try again.' }, 402);
  }
  if (updated.pending_update) return json({ error: 'The payment for the extra seats didn\'t go through. Please check the card on your account and try again.' }, 402);
  await t.db(env, 'licences?stripe_subscription=eq.' + encodeURIComponent(subId), 'PATCH', { seats: total }, 'return=minimal');
  return json({ ok: true, seats: total });
}

// ---------- Reports ----------
// The Reports page works out its tables in the browser, so it gets the plain rows: who is on the team,
// the modules in the plan, and each person's progress on each module.

async function report(ctx) {
  const all = await moduleList(ctx);
  const plan = ctx.licence ? ctx.licence.plans : null;
  const modules = all.filter(function (m) { return planAllows(plan, m.id); });
  const inPlan = new Set(modules.map(function (m) { return m.id; }));
  const learners = ctx.active.filter(function (m) { return m.learner; });
  const byUser = await progressRows(ctx, learners.map(function (m) { return m.user_id; }).filter(Boolean),
    'user_id,module_id,status,passed,score,completed_at,updated_at');
  const rows = [];
  learners.forEach(function (m) {
    (m.user_id && byUser[m.user_id] || []).forEach(function (r) {
      if (!inPlan.has(r.module_id)) return;
      rows.push({ email: m.email, module: r.module_id, status: r.status, passed: r.passed, score: r.score === null || r.score === undefined ? null : Math.round(r.score * 100), completed_at: r.completed_at, updated_at: r.updated_at });
    });
  });
  return {
    team: { id: ctx.teamId, name: (ctx.teams.find(function (x) { return x.id === ctx.teamId; }) || {}).name || 'My team' },
    teams: ctx.teams.map(function (x) { return { id: x.id, name: x.name }; }),
    plan, modules,
    people: learners.map(function (m) { return { email: m.email, name: m.name || '', joined: !!m.user_id }; }),
    rows
  };
}

// ---------- SCORM downloads ----------

async function scormLicence(ctx) {
  const rows = await ctx.t.db(ctx.env, 'scorm_licences?team_id=eq.' + ctx.q + '&select=starts_on,ends_on,staff_limit&order=ends_on.desc&limit=1', 'GET');
  const l = rows[0];
  if (!l) return null;
  const today = new Date().toISOString().slice(0, 10);
  return Object.assign({ active: l.starts_on <= today && today <= l.ends_on }, l);
}

async function scormIndex(ctx) {
  const r = await ctx.env.ASSETS.fetch(new Request(new URL('/scorm-files/index.json', ctx.url).toString()));
  return r.ok ? r.json() : { modules: [], pathways: [], releases: [] };
}

async function scormList(ctx) {
  const lic = await scormLicence(ctx);
  if (!lic) return json({ error: 'Your organisation doesn\'t have a SCORM licence. Contact us to ask about one.' }, 403);
  const index = await scormIndex(ctx);
  // When this team last downloaded each file, so changed modules can be marked "Updated".
  const log = await ctx.t.db(ctx.env, 'downloads?team_id=eq.' + ctx.q + '&select=module_id,file,at&order=at.desc&limit=5000', 'GET');
  const last = {};
  log.forEach(function (d) { if (d.module_id && !last[d.module_id]) last[d.module_id] = d.at; });
  index.pathways.forEach(function (p) {
    const got = log.find(function (d) { return d.file === p.file; });
    if (got) index.modules.filter(function (m) { return m.level === p.level; }).forEach(function (m) {
      if (!last[m.id] || got.at > last[m.id]) last[m.id] = got.at;
    });
  });
  index.modules.forEach(function (m) {
    m.downloaded = last[m.id] || null;
    m.updated = !!(m.downloaded && m.date && m.date > m.downloaded.slice(0, 10));
  });
  return json(Object.assign({ licence: lic }, index));
}

async function scormFile(ctx) {
  const lic = await scormLicence(ctx);
  if (!lic || !lic.active) return json({ error: 'Your SCORM licence isn\'t active, so packages can\'t be downloaded. Contact us to renew it.' }, 403);
  const index = await scormIndex(ctx);
  const f = ctx.url.searchParams.get('f') || '';
  const mod = index.modules.find(function (m) { return m.file === f; });
  const path = index.pathways.find(function (p) { return p.file === f; });
  if (!mod && !path) return json({ error: 'That file isn\'t available.' }, 404);
  const res = await ctx.env.ASSETS.fetch(new Request(new URL('/scorm-files/' + encodeURIComponent(f), ctx.url).toString()));
  if (!res.ok) return json({ error: 'That file isn\'t available.' }, 404);
  await ctx.t.db(ctx.env, 'downloads', 'POST', { team_id: ctx.teamId, user_id: ctx.user.id, email: ctx.user.email, file: f, module_id: mod ? mod.id : null }, 'return=minimal');
  return new Response(res.body, { headers: {
    'Content-Type': 'application/zip', 'Cache-Control': 'private, no-store',
    'Content-Disposition': 'attachment; filename="' + f + '"'
  } });
}
