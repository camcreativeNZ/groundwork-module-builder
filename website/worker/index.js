// Groundwork website server (Cloudflare Worker).
// Serves the built site, keeps the modules behind a login, takes payments through Stripe
// and sends contact-form emails. Secrets live in Cloudflare, never in this file.
//
// Settings (wrangler.jsonc "vars"): SITE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CONTACT_TO,
//   STRIPE_PRICE_FOUNDATIONS, EMAIL_FROM
// Secrets (npx wrangler secret put ...): SUPABASE_SECRET_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, RESEND_API_KEY

import { planAllows, verifyStripeSignature, readCookie, json, cart, PLANS, volumePercent } from './lib.js';
import { ONE_OFF, FOUNDING, foundingOpen } from './plans.mjs';
import { team } from './team.js';
import { owner } from './owner.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/learn/')) return await serveModule(request, env, url);
      if (url.pathname.startsWith('/scorm-files/')) return json({ error: 'Not found' }, 404);   // only via /api/team/scorm/file
      if (url.pathname.startsWith('/toolkit-files/')) return json({ error: 'Not found' }, 404); // only via /api/toolkit
      if (url.pathname === '/api/owner' || url.pathname.startsWith('/api/owner/')) return await owner(request, env, url, TOOLS);
      if (url.pathname === '/api/checkout' && request.method === 'POST') return await checkout(request, env);
      if (url.pathname === '/api/toolkit/checkout' && request.method === 'POST') return await toolkitCheckout(request, env);
      if (url.pathname === '/api/school/checkout' && request.method === 'POST') return await schoolCheckout(request, env);
      if (url.pathname === '/api/toolkit' && request.method === 'GET') return await toolkitFile(request, env, url);
      if (url.pathname === '/api/purchases' && request.method === 'GET') return await purchases(request, env);
      if (url.pathname === '/api/stripe-webhook' && request.method === 'POST') return await stripeWebhook(request, env);
      if (url.pathname === '/api/contact' && request.method === 'POST') return await contact(request, env);
      if (url.pathname === '/api/interest' && request.method === 'POST') return await interest(request, env);
      if (url.pathname === '/api/team' || url.pathname.startsWith('/api/team/')) return await team(request, env, url, TOOLS);
      if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
    } catch (e) {
      console.error('Request failed: ' + (e && e.message ? e.message : e));
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
    return env.ASSETS.fetch(request);
  }
};

// ---------- Supabase helpers ----------

async function getUser(env, token) {
  if (!token) return null;
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + token }
  });
  return r.ok ? r.json() : null;
}

// Every plan the signed-in person can use right now, for example ['full', 'building'].
async function myPlans(env, token) {
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/my_plans', {
    method: 'POST',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: '{}'
  });
  return r.ok ? (await r.json()) || [] : [];
}

// Server-side database writes, using the secret key (bypasses the row rules on purpose).
async function db(env, path, method, body, prefer) {
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/' + path, {
    method,
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      // New-style secret keys (sb_secret_...) go on the apikey header only: Supabase
      // rejects them as a Bearer token. Old JWT-style service keys still need both.
      ...(/^eyJ/.test(env.SUPABASE_SECRET_KEY || '') ? { Authorization: 'Bearer ' + env.SUPABASE_SECRET_KEY } : {}),
      'Content-Type': 'application/json',
      Prefer: prefer || 'return=representation'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) {
    const detail = await r.text();
    console.error('Database ' + method + ' ' + path.split('?')[0] + ' failed: ' + r.status + ' ' + detail.slice(0, 500));
    throw new Error('Database ' + method + ' failed: ' + r.status);
  }
  // With "return=minimal" the database answers with no body at all (201 or 204), so only read JSON when there is some.
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// ---------- Modules behind the login ----------

// A module is many files (page, styles, script, fonts, PDFs), so remember each login's plan for a minute
// rather than asking the login service again for every file.
const planCache = new Map();

async function planFor(env, token) {
  const hit = planCache.get(token);
  if (hit && hit.until > Date.now()) return hit;
  const user = await getUser(env, token);
  const entry = { user: !!user, plan: user ? await myPlans(env, token) : [], until: Date.now() + 60000 };
  if (planCache.size > 500) planCache.clear();
  planCache.set(token, entry);
  return entry;
}

async function serveModule(request, env, url) {
  const id = (url.pathname.split('/')[2] || '').toUpperCase();
  const token = readCookie(request.headers.get('Cookie'), 'gw_session');
  const back = '/login.html?next=' + encodeURIComponent('play.html?m=' + id);
  const who = token ? await planFor(env, token) : { user: false };
  if (!who.user) return Response.redirect(new URL(back, url).toString(), 302);
  if (!planAllows(who.plan, id)) return Response.redirect(new URL('/my-learning.html?locked=' + id, url).toString(), 302);
  const res = await env.ASSETS.fetch(request);
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, no-store');
  return out;
}

// ---------- Checkout ----------
// One payment for one or more yearly courses, all for the same number of learners. Two or more courses
// get the multi-course discount, which stays on the subscription for every renewal.

async function checkout(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await getUser(env, token);
  if (!user) return json({ error: 'Please log in or create an account first.' }, 401);
  const body = await request.json().catch(function () { return {}; });
  const wanted = Array.isArray(body.plans) ? body.plans : body.plan ? [body.plan] : [];
  const c = cart(wanted);
  const seats = Math.floor(Number(body.seats));
  if (!c.plans.length) return json({ error: 'Choose at least one course.' }, 400);
  if (!(seats >= 1 && seats <= 499)) return json({ error: 'Choose between 1 and 499 learners. For 500 or more, ask us for a quote.' }, 400);

  const form = {
    mode: 'subscription',
    customer_email: user.email,
    client_reference_id: user.id,
    'metadata[plans]': c.plans.join(','),
    'metadata[seats]': String(seats),
    'subscription_data[metadata][plans]': c.plans.join(','),
    success_url: env.SITE_URL + '/my-learning.html?paid=1',
    cancel_url: env.SITE_URL + '/pricing.html?cancelled=1'
  };
  for (let i = 0; i < c.plans.length; i++) {
    form['line_items[' + i + '][price]'] = await priceFor(env, c.plans[i]);
    form['line_items[' + i + '][quantity]'] = String(seats);
  }
  // The usual discount: multi-course plus volume, for the life of the subscription. Stripe takes one coupon at
  // checkout, so when the founding offer is bigger it is used for the first year, and the usual discount is
  // added to the subscription once it exists (see the webhook).
  const usual = c.discount + volumePercent(seats);
  form['metadata[discount]'] = String(usual);
  const founding = (await foundingCoupon(env, usual));
  if (founding) { form['discounts[0][coupon]'] = founding; form['metadata[founding]'] = '1'; }
  else if (usual) form['discounts[0][coupon]'] = await discountCoupon(env, usual);
  try {
    const s = await stripe(env, 'POST', 'checkout/sessions', form);
    return json({ url: s.url });
  } catch (e) {
    console.error('Checkout: ' + e.message);
    return json({ error: 'We couldn\'t start the payment. Please try again.' }, 502);
  }
}

// A school licence for AI for Educators: one yearly price for up to 100 staff, bought on its own.
async function schoolCheckout(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await getUser(env, token);
  if (!user) return json({ error: 'Please log in or create an account first.' }, 401);
  const plan = PLANS['educators-school'];
  const form = {
    mode: 'subscription',
    'line_items[0][price]': await priceFor(env, 'educators-school'),
    'line_items[0][quantity]': '1',
    customer_email: user.email,
    client_reference_id: user.id,
    'metadata[plans]': 'educators-school',
    'metadata[seats]': String(plan.staff),
    'subscription_data[metadata][plans]': 'educators-school',
    'subscription_data[metadata][seats_each]': String(plan.staff),
    success_url: env.SITE_URL + '/my-learning.html?paid=1',
    cancel_url: env.SITE_URL + '/pricing.html?cancelled=1#school'
  };
  const founding = await foundingCoupon(env, 0);
  if (founding) form['discounts[0][coupon]'] = founding;
  try {
    const s = await stripe(env, 'POST', 'checkout/sessions', form);
    return json({ url: s.url });
  } catch (e) {
    console.error('School checkout: ' + e.message);
    return json({ error: 'We couldn\'t start the payment. Please try again.' }, 502);
  }
}

// The AI Rollout Toolkit: a one-off payment. The file is kept behind the login, for the people who bought it.
async function toolkitCheckout(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await getUser(env, token);
  if (!user) return json({ error: 'Please log in or create an account first.' }, 401);
  try {
    const s = await stripe(env, 'POST', 'checkout/sessions', {
      mode: 'payment',
      'line_items[0][price]': await priceFor(env, 'toolkit'),
      'line_items[0][quantity]': '1',
      customer_email: user.email,
      client_reference_id: user.id,
      'metadata[item]': 'toolkit',
      success_url: env.SITE_URL + '/my-learning.html?paid=toolkit',
      cancel_url: env.SITE_URL + '/courses/ai-rollout-toolkit.html?cancelled=1'
    });
    return json({ url: s.url });
  } catch (e) {
    console.error('Toolkit checkout: ' + e.message);
    return json({ error: 'We couldn\'t start the payment. Please try again.' }, 502);
  }
}

// The one-off things the signed-in person has bought, for My learning.
async function purchases(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await getUser(env, token);
  if (!user) return json({ error: 'Please log in again.' }, 401);
  const rows = await db(env, 'purchases?user_id=eq.' + encodeURIComponent(user.id) + '&select=item,bought_at,updates_until', 'GET');
  return json({ purchases: rows });
}

async function toolkitFile(request, env, url) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const user = await getUser(env, token);
  if (!user) return json({ error: 'Please log in again.' }, 401);
  const rows = await db(env, 'purchases?user_id=eq.' + encodeURIComponent(user.id) + '&item=eq.toolkit&select=item', 'GET');
  if (!rows.length) return json({ error: 'You haven\'t bought the toolkit yet.' }, 403);
  const res = await env.ASSETS.fetch(new Request(new URL('/toolkit-files/' + ONE_OFF.toolkit.file, url).toString()));
  if (!res.ok) return json({ error: 'The toolkit file is missing. Please contact us.' }, 500);
  return new Response(res.body, { headers: {
    'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="' + ONE_OFF.toolkit.file + '"', 'Cache-Control': 'private, no-store'
  } });
}

// The Stripe price for a plan (yearly, per learner) or a one-off item. Prices come from plans.mjs: each
// amount gets its own Stripe price, found by a lookup key and made the first time it's needed, so a new
// price in plans.mjs needs no work in Stripe. Foundations can also be set in wrangler.jsonc.
const priceCache = new Map();
async function priceFor(env, key) {
  const fixed = { foundations: env.STRIPE_PRICE_FOUNDATIONS }[key];
  if (fixed) return fixed;
  const item = PLANS[key] || ONE_OFF[key];
  const once = !PLANS[key];
  const cents = Math.round(item.price * 100);
  const lookup = 'gw_' + key.replace(/-/g, '_') + (once ? '_once_' : '_year_') + cents;
  if (priceCache.has(lookup)) return priceCache.get(lookup);
  const found = await stripe(env, 'GET', 'prices?active=true&lookup_keys[]=' + encodeURIComponent(lookup));
  let id = found.data && found.data[0] && found.data[0].id;
  if (!id) {
    const form = { currency: 'usd', unit_amount: String(cents), lookup_key: lookup, 'product_data[name]': 'Groundwork: ' + item.name + (once ? '' : item.school ? ' (per school, per year)' : ' (per learner, per year)') };
    if (!once) form['recurring[interval]'] = 'year';
    id = (await stripe(env, 'POST', 'prices', form)).id;
  }
  priceCache.set(lookup, id);
  return id;
}

// The usual discount (multi-course plus volume) as a Stripe coupon that lasts for the life of the
// subscription: one coupon per percentage, made the first time it's needed.
async function discountCoupon(env, percent) {
  const id = 'gw-discount-' + percent;
  const r = await fetch(stripeApi(env) + 'coupons/' + id, { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } });
  if (r.ok) return id;
  await stripe(env, 'POST', 'coupons', { id, percent_off: String(percent), duration: 'forever', name: 'Groundwork discount (' + percent + '%)' });
  return id;
}

// The founding-customer offer as a Stripe coupon: off the first year only, limited to the first customers
// and to the offer's end date. Returns null when the offer is closed or used up, or isn't bigger than the
// buyer's usual discount.
async function foundingCoupon(env, usual) {
  if (!foundingOpen() || FOUNDING.percent <= usual) return null;
  const id = 'gw-founding-' + FOUNDING.percent;
  const r = await fetch(stripeApi(env) + 'coupons/' + id, { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } });
  if (r.ok) { const c = await r.json(); return c.valid === false ? null : id; }
  try {
    await stripe(env, 'POST', 'coupons', { id, percent_off: String(FOUNDING.percent), duration: 'once', max_redemptions: String(FOUNDING.customers),
      redeem_by: String(Math.floor(Date.parse(FOUNDING.until + 'T00:00:00Z') / 1000)), name: 'Founding-customer offer (' + FOUNDING.percent + '% off the first year)' });
    return id;
  } catch (e) { console.error('Founding coupon: ' + e.message); return null; }
}

// ---------- Stripe tells us about payments ----------

async function stripeWebhook(request, env) {
  const raw = await request.text();
  const ok = await verifyStripeSignature(raw, request.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return json({ error: 'Bad signature' }, 400);
  const event = JSON.parse(raw);
  const o = event.data.object;

  if (event.type === 'checkout.session.completed' && o.mode === 'payment' && o.metadata && o.metadata.item === 'toolkit') {
    const existing = await db(env, 'purchases?stripe_session=eq.' + encodeURIComponent(o.id) + '&select=id', 'GET');
    if (existing.length) return json({ received: true });            // Stripe can send an event twice
    const email = ((o.customer_details && o.customer_details.email) || o.customer_email || '').toLowerCase();
    await db(env, 'purchases', 'POST', {
      user_id: o.client_reference_id, email, item: 'toolkit', stripe_session: o.id,
      updates_until: new Date(Date.now() + ONE_OFF.toolkit.updatesDays * 86400000).toISOString()
    }, 'return=minimal');
  }

  if (event.type === 'checkout.session.completed' && o.mode === 'subscription') {
    const existing = await db(env, 'licences?stripe_subscription=eq.' + encodeURIComponent(o.subscription) + '&select=id', 'GET');
    if (existing.length) return json({ received: true });            // Stripe can send an event twice
    const sub = await stripeGet(env, 'subscriptions/' + o.subscription);
    // Older checkouts sent one plan; newer ones a comma-separated list.
    const asked = String(o.metadata.plans || o.metadata.plan || '').split(',');
    const plans = asked.includes('educators-school') ? ['educators-school'] : cart(asked).plans;
    const plan = plans[0];
    const seats = Number(o.metadata.seats);
    const email = (o.customer_details && o.customer_details.email) || o.customer_email;
    const team = (await db(env, 'teams', 'POST', { name: seats === 1 ? 'Personal' : 'My team', created_by: o.client_reference_id }))[0];
    await db(env, 'licences', 'POST', {
      team_id: team.id, plan, plans, seats, status: 'active',
      renews_at: new Date(periodEnd(sub) * 1000).toISOString(),
      stripe_customer: o.customer, stripe_subscription: o.subscription
    });
    // The buyer is the admin, and takes a seat (they can change this on the Team page).
    await db(env, 'members', 'POST', { team_id: team.id, email: email.toLowerCase(), user_id: o.client_reference_id, role: 'admin', learner: true });
    // Bought with the founding offer: the usual discount (if any) takes over from renewal.
    const usual = Number(o.metadata.discount) || (o.metadata.multi === '1' ? 10 : 0);
    if (usual && (o.metadata.founding === '1' || o.metadata.multi === '1')) {
      try { await stripe(env, 'POST', 'subscriptions/' + encodeURIComponent(o.subscription), { 'discounts[0][coupon]': await discountCoupon(env, usual) }); }
      catch (e) { console.error('Usual discount after founding offer: ' + e.message); }
    }
    // A big enough Workplace bundle comes with the Rollout Toolkit.
    if (plans.includes('full') && seats >= ONE_OFF.toolkit.freeWithBundleSeats) {
      await db(env, 'purchases', 'POST', {
        user_id: o.client_reference_id, email: email.toLowerCase(), item: 'toolkit', stripe_session: o.id,
        updates_until: new Date(Date.now() + ONE_OFF.toolkit.updatesDays * 86400000).toISOString()
      }, 'return=minimal');
    }
  }

  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const status = event.type === 'customer.subscription.deleted' || o.status === 'canceled' ? 'cancelled'
      : o.status === 'past_due' || o.status === 'unpaid' ? 'past_due' : 'active';
    const qty = o.items && o.items.data && o.items.data[0] ? o.items.data[0].quantity : undefined;
    const patch = { status, renews_at: new Date(periodEnd(o) * 1000).toISOString() };
    // A school licence is one item for many staff; seats_each says how many people one unit covers.
    if (qty) patch.seats = qty * Number((o.metadata && o.metadata.seats_each) || 1);
    await db(env, 'licences?stripe_subscription=eq.' + encodeURIComponent(o.id), 'PATCH', patch, 'return=minimal');
  }
  return json({ received: true });
}

// Stripe moved current_period_end from the subscription onto its items in 2025; read either.
function periodEnd(sub) {
  if (sub.current_period_end) return sub.current_period_end;
  const item = sub.items && sub.items.data && sub.items.data[0];
  return item && item.current_period_end ? item.current_period_end : Math.floor(Date.now() / 1000) + 365 * 86400;
}

// The outside services can be swapped for stand-ins when testing (STRIPE_API, RESEND_API).
function stripeApi(env) { return env.STRIPE_API || 'https://api.stripe.com/v1/'; }

// Any Stripe call: a GET, or a POST with form fields. Throws if Stripe says no.
async function stripe(env, method, path, form) {
  const r = await fetch(stripeApi(env) + path, {
    method,
    headers: Object.assign({ Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY }, form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    body: form ? new URLSearchParams(form) : undefined
  });
  const out = await r.json().catch(function () { return {}; });
  if (!r.ok) throw new Error('Stripe ' + method + ' ' + path.split('?')[0] + ' failed: ' + r.status + ' ' + JSON.stringify(out.error || {}).slice(0, 300));
  return out;
}

async function stripeGet(env, path) {
  const r = await fetch(stripeApi(env) + path, { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } });
  if (!r.ok) throw new Error('Stripe GET ' + path + ' failed: ' + r.status);
  return r.json();
}

// ---------- Contact form ----------

async function contact(request, env) {
  const b = await request.json().catch(function () { return {}; });
  const name = String(b.name || '').trim().slice(0, 200);
  const email = String(b.email || '').trim().slice(0, 200);
  const message = String(b.message || '').trim().slice(0, 5000);
  if (b.website) return json({ ok: true });                         // hidden field: bots fill it in
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return json({ error: 'Please add your name, a valid email address and a message.' }, 400);
  const lines = [
    'Name: ' + name, 'Email: ' + email, 'Organisation: ' + String(b.organisation || '-').slice(0, 200),
    'About: ' + String(b.topic || '-').slice(0, 100), 'Learners: ' + String(b.learners || '-').slice(0, 20), '', message
  ].join('\n');
  await sendEmail(env, { to: env.CONTACT_TO, reply_to: email, subject: 'Website enquiry: ' + String(b.topic || 'General question').slice(0, 100), text: lines });
  await sendEmail(env, {
    to: email,
    subject: 'We\'ve got your message',
    text: 'Hi ' + name + ',\n\nThanks for getting in touch with Groundwork AI Training. This is a copy of your message so you know it arrived. We\'ll get back to you.\n\n---\n' + lines + '\n\nGroundwork AI Training'
  });
  return json({ ok: true });
}

// "Tell me when it's ready" on a coming-soon course: one email to Groundwork with the address to follow up.
async function interest(request, env) {
  const b = await request.json().catch(function () { return {}; });
  if (b.website) return json({ ok: true });                         // hidden field: bots fill it in
  const email = String(b.email || '').trim().slice(0, 200);
  const course = String(b.course || '').trim().slice(0, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !course) return json({ error: 'Please add a valid email address.' }, 400);
  await sendEmail(env, {
    to: env.CONTACT_TO, reply_to: email, subject: 'Course interest: ' + course,
    text: email + ' would like to hear when ' + course + ' opens.\n\nPage: ' + String(b.page || '-').slice(0, 200)
  });
  return json({ ok: true });
}

function emailFrom(env) {
  return env.EMAIL_FROM || 'Groundwork AI Training <hello@' + new URL(env.SITE_URL).hostname + '>';
}

// Several emails in one request (the email service takes up to 100 at a time).
// Several emails in one request (the email service takes up to 100 at a time). If the service refuses the
// batch (one bad address refuses them all), each email is tried on its own so the good ones still go.
// Returns { sent, failed: [{ to, reason }] }.
async function sendEmails(env, list) {
  const r = await fetch((env.RESEND_API || 'https://api.resend.com/') + 'emails/batch', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(list.map(function (m) { return Object.assign({ from: emailFrom(env) }, m); }))
  });
  if (r.ok) return { sent: list.length, failed: [] };
  const why = r.status + ' ' + (await r.text()).slice(0, 300);
  console.error('Email batch refused: ' + why);
  if (list.length > 40) return { sent: 0, failed: list.map(function (m) { return { to: m.to, reason: why }; }) };
  const out = { sent: 0, failed: [] };
  for (const m of list) {
    try { await sendEmail(env, m); out.sent++; } catch (e) { out.failed.push({ to: m.to, reason: String(e.message).replace(/^Email failed: /, '') }); }
  }
  return out;
}

// What the Team and Owner pages' server side (team.js, owner.js) is allowed to use.
const TOOLS = { db, getUser, stripe, sendEmails, discountCoupon };

async function sendEmail(env, m) {
  const r = await fetch((env.RESEND_API || 'https://api.resend.com/') + 'emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ from: emailFrom(env) }, m))
  });
  if (!r.ok) throw new Error('Email failed: ' + r.status + ' ' + (await r.text()));
}
