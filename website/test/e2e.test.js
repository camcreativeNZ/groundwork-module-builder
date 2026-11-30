'use strict';
// Whole-website test: runs the real server (wrangler dev) against stand-ins for the login service,
// Stripe and Resend, then buys seats, logs in, opens modules and saves progress in a real browser.
// Run with: npm run website:test   (builds the site first)
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { launch } = require('../../src/browser');
const { standIns } = require('./stand-ins');

const ROOT = path.join(__dirname, '..', '..');
const SITE = 'http://127.0.0.1:8787';
const FAKE = 'http://127.0.0.1:54321';
const WHSEC = 'whsec_stand_in';
const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let S, wrangler, browser;

async function waitFor(url) {
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(url); if (r.status) return; } catch (e) { /* not ready */ }
    await new Promise(function (r) { setTimeout(r, 500); });
  }
  throw new Error('Server did not start: ' + url);
}

test.before(async function () {
  S = standIns();
  await new Promise(function (r) { S.server.listen(54321, '127.0.0.1', r); });
  const vars = {
    SITE_URL: SITE, SUPABASE_URL: FAKE, SUPABASE_SECRET_KEY: S.SECRET, STRIPE_SECRET_KEY: 'sk_test_stand_in',
    STRIPE_WEBHOOK_SECRET: WHSEC, RESEND_API_KEY: 're_stand_in', STRIPE_API: FAKE + '/stripe/', RESEND_API: FAKE + '/resend/',
    STRIPE_PRICE_FOUNDATIONS: 'price_foundations_test'
  };
  const args = ['wrangler', 'dev', '-c', 'website/wrangler.jsonc', '--port', '8787', '--ip', '127.0.0.1'];
  Object.keys(vars).forEach(function (k) { args.push('--var', k + ':' + vars[k]); });
  wrangler = spawn('npx', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  wrangler.stdout.on('data', function (d) { log += d; });
  wrangler.stderr.on('data', function (d) { log += d; });
  wrangler.on('exit', function (c) { if (c) console.error(log); });
  await waitFor(SITE + '/');
  browser = await launch();
});

test.after(async function () {
  if (browser) await browser.close();
  if (wrangler) try { process.kill(-wrangler.pid); } catch (e) { /* gone */ }
  S.server.close();
});

// A browser with the site's login settings pointed at the stand-in.
async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.route('**/config.js', function (route) {
    route.fulfill({ contentType: 'text/javascript', body: 'window.GW_CONFIG = ' + JSON.stringify({ siteUrl: SITE, supabaseUrl: FAKE, supabaseKey: 'sb_publishable_stand_in' }) + ';' });
  });
  const page = await ctx.newPage();
  page.on('pageerror', function (e) { throw e; });
  return page;
}

async function axe(page, label) {
  await page.addScriptTag({ path: require.resolve('axe-core') });
  const r = await page.evaluate(function (tags) { return window.axe.run(document, { runOnly: tags }); }, AXE);
  assert.deepEqual(r.violations.map(function (v) { return label + ': ' + v.id + ' ' + v.nodes.map(function (n) { return n.target; }).join(' '); }), []);
}

function signed(event) {
  const raw = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const v1 = crypto.createHmac('sha256', WHSEC).update(t + '.' + raw).digest('hex');
  return fetch(SITE + '/api/stripe-webhook', { method: 'POST', headers: { 'Stripe-Signature': 't=' + t + ',v1=' + v1 }, body: raw });
}

async function signUp(page, email) {
  await page.fill('#s-email', email);
  await page.fill('#s-pass', 'a good password');
  await page.click('#signup-form button[type=submit]');
}

test('modules are locked until you log in', async function () {
  const r = await fetch(SITE + '/learn/F1/index.html', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.match(r.headers.get('location'), /\/login\.html\?next=play\.html%3Fm%3DF1$/);
  const r2 = await fetch(SITE + '/learn/F1/index.html', { redirect: 'manual', headers: { Cookie: 'gw_session=made-up' } });
  assert.equal(r2.status, 302);
});

test('buy the Workplace bundle and Building with Claude together, then learn and save progress', async function () {
  const page = await newPage();
  await page.goto(SITE + '/pricing.html');
  assert.equal(await page.isChecked('#pick-full'), true);
  assert.equal(await page.isDisabled('#pick-essentials'), true);             // the Workplace bundle already has it
  await page.check('#pick-building');
  await page.fill('#seats', '3');
  assert.equal(await page.isVisible('#discount-line'), true);
  assert.equal(await page.textContent('#total'), 'US$547.20');               // (99 + 129) × 3, less the 20% founding offer
  assert.match(await page.textContent('#discount-label'), /Founding-customer offer/);
  assert.equal(await page.isVisible('#renew-note'), true);                    // the 10% starts at renewal
  assert.equal(await page.isVisible('#kit-bonus'), false);                    // only from 50 bundle seats
  await axe(page, 'pricing with two courses');
  await page.click('#checkout button[type=submit]');
  await page.waitForURL(/signup(\.html)?\?/);
  await axe(page, 'signup');
  await signUp(page, 'buyer@example.com');
  await page.waitForURL(/pricing(\.html)?\?buy=1/);
  assert.equal(await page.inputValue('#seats'), '3');
  assert.equal(await page.isChecked('#pick-full'), true);
  assert.equal(await page.isChecked('#pick-building'), true);
  await page.click('#checkout button[type=submit]');
  await page.waitForURL(FAKE + '/stripe/pay');
  const c = S.state.checkouts[0].form;
  assert.equal(c['line_items[0][price]'], 'price_gw_full_year_9900');
  assert.equal(c['line_items[0][quantity]'], '3');
  assert.equal(c['line_items[1][price]'], 'price_gw_building_year_12900');  // made in Stripe the first time
  assert.equal(c['line_items[1][quantity]'], '3');
  assert.equal(c['discounts[0][coupon]'], 'gw-founding-20');
  assert.equal(S.state.coupons[0].duration, 'once');
  assert.equal(S.state.coupons[0].max_redemptions, '50');
  assert.equal(c['metadata[discount]'], '10');                          // the usual discount, for renewals
  assert.equal(c['metadata[founding]'], '1');
  assert.equal(c['metadata[plans]'], 'full,building');
  assert.equal(c.customer_email, 'buyer@example.com');

  // Stripe tells our server the payment went through.
  const buyer = S.state.users.find(function (u) { return u.email === 'buyer@example.com'; });
  const event = { type: 'checkout.session.completed', data: { object: {
    mode: 'subscription', subscription: 'sub_1', customer: 'cus_1', client_reference_id: buyer.id,
    customer_email: 'buyer@example.com', metadata: { plans: 'full,building', seats: '3', discount: '10', founding: '1' }
  } } };
  assert.equal((await signed(event)).status, 200);
  assert.equal((await signed(event)).status, 200);                    // sent twice: still one licence
  // The multi-course discount is put on the subscription for renewals.
  assert.ok((S.state.stripeUpdates || []).some(function (f) { return f['discounts[0][coupon]'] === 'gw-discount-10'; }));
  assert.equal(S.state.licences.length, 1);
  assert.equal(S.state.licences[0].seats, 3);
  assert.equal(S.state.members[0].role, 'admin');
  assert.deepEqual(S.planOf(buyer.id), ['building', 'full']);

  await page.goto(SITE + '/my-learning.html?paid=1');
  await page.waitForSelector('#ml[aria-busy=false]');
  assert.match(await page.textContent('#ml-plan'), /Workplace bundle and Building with Claude/);
  assert.equal(await page.isVisible('.ml-item[data-id=D1] [data-open]'), true);
  assert.equal(await page.isVisible('.ml-item[data-id=W1] [data-open]'), true);
  assert.match(await page.textContent('#ml-notice'), /Your modules are ready/);
  assert.equal(await page.isVisible('.ml-item[data-id=P1] [data-open]'), true);
  assert.equal(await page.isVisible('.ml-item[data-id=F1] .ml-aid'), true);
  assert.equal(await page.textContent('#nav-account'), 'My learning');
  await axe(page, 'my-learning');

  // Open F1 and move on two screens: progress is saved to the account.
  await page.click('.ml-item[data-id=F1] [data-open]');
  await page.waitForURL(/play(\.html)?\?m=F1/);
  const frame = page.frameLocator('#play-iframe');
  await frame.locator('#nextBtn').waitFor();
  await frame.locator('#nextBtn').click();
  await frame.locator('#nextBtn').click();
  await page.waitForFunction(function () { return /saved/.test(document.getElementById('play-saved').textContent); });
  const row = S.state.progress.find(function (p) { return p.user_id === buyer.id && p.module_id === 'F1'; });
  assert.ok(row, 'progress row saved');
  assert.equal(row.location, '2');
  assert.equal(row.status, 'incomplete');
  await axe(page, 'play');

  // Come back later: the module opens where the learner left off, and My learning says so.
  await page.goto(SITE + '/play.html?m=F1');
  await page.frameLocator('#play-iframe').locator('.screen:not([hidden]) h2').first().waitFor();
  const shown = await page.frameLocator('#play-iframe').locator('#counter').textContent();
  assert.match(shown, /3/);
  await page.goto(SITE + '/my-learning.html');
  await page.waitForSelector('#ml[aria-busy=false]');
  assert.equal(await page.textContent('.ml-item[data-id=F1] [data-status]'), 'In progress');

  // Log out: the modules lock again.
  await page.click('#sign-out');
  await page.waitForURL(SITE + '/');
  const r = await page.request.get(SITE + '/learn/F1/index.html', { maxRedirects: 0 });
  assert.equal(r.status(), 302);
});

test('Foundations opens only the Foundations modules', async function () {
  const u = { id: 'user-found', email: 'found@example.com', password: 'a good password' };
  S.state.users.push(u);
  S.state.teams.push({ id: 'team-found' });
  S.state.licences.push({ id: 'lic-found', team_id: 'team-found', plan: 'foundations', seats: 1, status: 'active', renews_at: new Date(Date.now() + 86400000).toISOString() });
  S.state.members.push({ team_id: 'team-found', email: u.email, user_id: u.id, role: 'admin', learner: true });

  const page = await newPage();
  await page.goto(SITE + '/login.html?next=my-learning.html');
  await axe(page, 'login');
  await page.fill('#l-email', u.email);
  await page.fill('#l-pass', 'wrong password');
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#l-error:not([hidden])');
  assert.match(await page.textContent('#l-error'), /don't match/);
  await page.fill('#l-pass', u.password);
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/my-learning(\.html)?/);
  await page.waitForSelector('#ml[aria-busy=false]');
  assert.match(await page.textContent('#ml-plan'), /Foundations/);
  assert.equal(await page.isVisible('.ml-item[data-id=F2] [data-open]'), true);
  assert.equal(await page.isVisible('.ml-item[data-id=P1] [data-open]'), false);
  assert.equal(await page.isVisible('.ml-item[data-id=P1] [data-locked]'), true);

  // Typing the address of a locked module goes back to My learning with a note.
  await page.goto(SITE + '/learn/P1/index.html');
  await page.waitForURL(/my-learning(\.html)?\?locked=P1/);
  await page.waitForSelector('#ml-notice:not([hidden])');
  assert.match(await page.textContent('#ml-notice'), /P1 isn't in your plan/);
  await page.goto(SITE + '/play.html?m=P1');
  await page.waitForSelector('#play-notice:not([hidden])');
  assert.equal(await page.isVisible('#play-frame'), false);
});

test('a cancelled subscription closes the modules', async function () {
  const event = { type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'canceled', items: { data: [{ quantity: 3, current_period_end: Math.floor(Date.now() / 1000) + 1000 }] } } } };
  assert.equal((await signed(event)).status, 200);
  assert.equal(S.state.licences[0].status, 'cancelled');
  const buyer = S.state.users.find(function (u) { return u.email === 'buyer@example.com'; });
  assert.deepEqual(S.planOf(buyer.id), []);
});

test('payment messages without a good signature are refused', async function () {
  const r = await fetch(SITE + '/api/stripe-webhook', { method: 'POST', headers: { 'Stripe-Signature': 't=1,v1=00' }, body: '{}' });
  assert.equal(r.status, 400);
});

test('reset password and contact pages work', async function () {
  const page = await newPage();
  await page.goto(SITE + '/reset.html');
  await axe(page, 'reset');
  await page.fill('#r-email', 'someone@example.com');
  await page.click('#reset-form button[type=submit]');
  await page.waitForSelector('#r-ok:not([hidden])');

  await page.goto(SITE + '/contact.html');
  await page.fill('#c-name', 'Aroha Smith');
  await page.fill('#c-email', 'aroha@example.com');
  await page.fill('#c-msg', 'Do you have a plan for 600 staff?');
  await page.click('#contact-form button[type=submit]');
  await page.waitForSelector('#c-sent:not([hidden])');
  assert.equal(S.state.emails.length, 2);
  assert.equal(S.state.emails[0].to, 'camcreative@icloud.com');
  assert.equal(S.state.emails[0].reply_to, 'aroha@example.com');
  assert.equal(S.state.emails[1].to, 'aroha@example.com');
  await axe(page, 'contact sent');
});

test('course pages are accessible, links work, and Buy this course ticks the right box', async function () {
  const pages = ['/', '/courses.html', '/pricing.html', '/for-educators.html', '/for-small-business.html',
    '/courses/ai-at-work-essentials.html', '/courses/safe-ai-use.html', '/courses/leading-ai-at-work.html',
    '/courses/ai-for-small-business.html', '/courses/ai-for-educators.html', '/courses/building-with-claude.html',
    '/courses/ai-rollout-toolkit.html', '/modules/w1.html'];
  const page = await newPage();
  const links = new Set();
  for (const p of pages) {
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(SITE + p);
      await axe(page, p + ' (' + scheme + ')');
    }
    (await page.$$eval('a[href]', function (as) { return as.map(function (a) { return a.href; }); }))
      .filter(function (h) { return h.startsWith(SITE) && !/\/learn\//.test(h); })
      .forEach(function (h) { links.add(h.split('#')[0]); });
  }
  for (const h of links) {
    const r = await fetch(h);
    assert.equal(r.status, 200, 'broken link: ' + h);
  }
  // Building with Claude is sold on its own, says what learners need first, and links to the checkout.
  await page.goto(SITE + '/courses/building-with-claude.html');
  assert.match(await page.textContent('main'), /isn't part of the Workplace bundle/);
  assert.match(await page.textContent('main'), /coding skills/);
  await page.click('main a[href*="add=building"]');
  await page.waitForURL(/pricing(\.html)?\?add=building/);
  assert.equal(await page.isChecked('#pick-building'), true);
  assert.equal(await page.isChecked('#pick-full'), true);
  // A course the Workplace bundle includes, bought on its own.
  await page.goto(SITE + '/courses/ai-for-educators.html');
  await page.click('main a[href*="add=educators"]');
  await page.waitForURL(/pricing(\.html)?\?add=educators/);
  assert.equal(await page.isChecked('#pick-educators'), true);
  assert.equal(await page.isChecked('#pick-full'), false);
  assert.equal(await page.textContent('#total'), 'US$240');                         // 10 × US$30, less the 20% founding offer
});

test('the AI Rollout Toolkit: pay once, then download it from My learning', async function () {
  const blocked = await fetch(SITE + '/toolkit-files/Groundwork-AI-Rollout-Toolkit.zip');
  assert.equal(blocked.status, 404);                                          // never straight from the site
  const page = await newPage();
  await page.goto(SITE + '/courses/ai-rollout-toolkit.html');
  await axe(page, 'toolkit page');
  await page.click('#toolkit-buy');
  await page.waitForURL(/signup(\.html)?\?/);
  await signUp(page, 'kit@example.com');
  await page.waitForURL(/ai-rollout-toolkit(\.html)?\?buy=1/);
  await page.click('#toolkit-buy');
  await page.waitForURL(FAKE + '/stripe/pay');
  const c = S.state.checkouts[S.state.checkouts.length - 1].form;
  assert.equal(c.mode, 'payment');
  assert.equal(c['line_items[0][price]'], 'price_gw_toolkit_once_50000');
  assert.equal(c['discounts[0][coupon]'], undefined);

  const kit = S.state.users.find(function (u) { return u.email === 'kit@example.com'; });
  const token = { headers: { Authorization: 'Bearer tok-' + kit.id } };
  assert.equal((await fetch(SITE + '/api/toolkit', token)).status, 403);     // not paid yet
  const event = { type: 'checkout.session.completed', data: { object: {
    id: 'cs_kit', mode: 'payment', client_reference_id: kit.id, customer_email: 'kit@example.com', metadata: { item: 'toolkit' }
  } } };
  assert.equal((await signed(event)).status, 200);
  assert.equal((await signed(event)).status, 200);                           // sent twice: still one purchase
  assert.equal(S.state.purchases.length, 1);
  const file = await fetch(SITE + '/api/toolkit', token);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'application/zip');
  assert.ok((await file.arrayBuffer()).byteLength > 100000);

  await page.goto(SITE + '/my-learning.html?paid=toolkit');
  await page.waitForSelector('#ml-purchases:not([hidden])');
  assert.match(await page.textContent('#ml-notice'), /Toolkit is ready to download/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#ml-kit-download')]);
  assert.equal(download.suggestedFilename(), 'Groundwork-AI-Rollout-Toolkit.zip');
  await axe(page, 'my learning with the toolkit');
});

test('team admins invite people, upload a spreadsheet, add seats, remove people and download progress', async function () {
  const admin = { id: 'user-corp-admin', email: 'admin@corp.example', password: 'a good password' };
  const existing = { id: 'user-corp-existing', email: 'existing@corp.example', password: 'a good password' };
  S.state.users.push(admin, existing);
  S.state.teams.push({ id: 'team-corp', name: 'My team' });
  S.state.licences.push({ id: 'lic-corp', team_id: 'team-corp', plan: 'full', seats: 3, status: 'active', stripe_subscription: 'sub_corp', renews_at: new Date(Date.now() + 200 * 86400000).toISOString() });
  S.state.members.push({ team_id: 'team-corp', email: admin.email, user_id: admin.id, role: 'admin', learner: true, invited_at: new Date().toISOString(), removed_at: null });
  S.sub('sub_corp').quantity = 3;
  const member = function (email) { return S.state.members.find(function (m) { return m.team_id === 'team-corp' && m.email === email; }); };

  // Learners (and people with no team) can't use the team admin server.
  const no = await fetch(SITE + '/api/team', { headers: { Authorization: 'Bearer tok-' + existing.id } });
  assert.equal(no.status, 403);
  assert.equal((await fetch(SITE + '/api/team')).status, 401);

  const page = await newPage();
  await page.goto(SITE + '/login.html?next=my-learning.html');
  await page.fill('#l-email', admin.email);
  await page.fill('#l-pass', admin.password);
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/my-learning/);
  await page.waitForSelector('#ml-team:not([hidden])');
  await page.click('#ml-team');
  await page.waitForURL(/team(\.html)?$/);
  await page.waitForSelector('#team[aria-busy=false]');
  assert.equal(await page.textContent('#t-seats'), '1 of 3 seats used (2 free)');
  assert.match(await page.textContent('#team-plan'), /Workplace bundle\. Renews on/);
  for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); await axe(page, 'team (' + scheme + ')'); }
  await page.emulateMedia({ colorScheme: 'light' });

  // Typed in: one good, one wrong, one twice, and someone who already has an account.
  await page.fill('#i-list', 'new.person@corp.example, New Person\nnot-an-email\nNew.Person@corp.example\nexisting@corp.example');
  await page.click('#invite-form button[type=submit]');
  await page.waitForSelector('#i-preview:not([hidden])');
  assert.match(await page.textContent('#i-summary'), /2 people are ready to invite\. 2 rows have a problem/);
  assert.match(await page.textContent('#i-problems'), /Email address looks wrong/);
  assert.match(await page.textContent('#i-problems'), /Listed more than once/);
  await axe(page, 'team invite preview');
  assert.equal(member('new.person@corp.example'), undefined, 'checking sends nothing');
  const before = S.state.emails.length;
  await page.click('#i-send');
  await page.waitForSelector('#i-ok:not([hidden])');
  assert.match(await page.textContent('#i-ok'), /2 people have been invited/);
  assert.equal(member('new.person@corp.example').name, 'New Person');
  const sent = S.state.emails.slice(before);
  assert.deepEqual(sent.map(function (m) { return m.to; }).sort(), ['existing@corp.example', 'new.person@corp.example']);
  assert.match(sent[0].subject, /You have been given a place on Groundwork AI Training/);
  assert.match(sent[0].text, /^Hello/);
  assert.doesNotMatch(sent[0].text, /Kia ora/);
  await page.waitForFunction(function () { return /3 of 3 seats used/.test(document.getElementById('t-seats').textContent); });

  // A spreadsheet with more people than free seats: nothing can be sent until seats are added.
  await page.setInputFiles('#i-file', { name: 'staff.csv', mimeType: 'text/csv', buffer: Buffer.from('Email,First name,Last name\r\nana.one@corp.example,Ana,One\r\n"ben.two@corp.example",Ben,Two\r\n') });
  await page.click('#invite-form button[type=submit]');
  await page.waitForSelector('#i-preview:not([hidden])');
  assert.match(await page.textContent('#i-summary'), /You need 2 more seats/);
  assert.equal(await page.isDisabled('#i-send'), true);
  assert.equal(await page.inputValue('#s-add'), '2');

  await page.click('#seats-form button[type=submit]');
  await page.waitForSelector('#s-quote:not([hidden])');
  assert.match(await page.textContent('#s-quote-text'), /Adding 2 seats costs US\$60\.00 today.*renews with 5 seats/);
  await page.click('#s-pay');
  await page.waitForSelector('#sa-ok:not([hidden])');
  assert.equal(S.sub('sub_corp').quantity, 5);
  assert.equal(S.state.stripeUpdates.at(-1).proration_behavior, 'always_invoice');
  assert.equal(S.state.stripeUpdates.at(-1).payment_behavior, 'pending_if_incomplete');
  assert.equal(S.state.licences.find(function (l) { return l.id === 'lic-corp'; }).seats, 5);

  await page.click('#invite-form button[type=submit]');
  await page.waitForFunction(function () { return !document.getElementById('i-send').disabled; });
  await page.click('#i-send');
  await page.waitForSelector('#i-ok:not([hidden])');
  assert.equal(member('ana.one@corp.example').name, 'Ana One');
  await page.waitForFunction(function () { return /5 of 5 seats used/.test(document.getElementById('t-seats').textContent); });

  // Who's on the team: counts, search and the "invited, not joined" filter.
  assert.match(await page.textContent('#t-count'), /5 people are on your team: 1 joined, 4 invited but not joined yet/);
  await page.fill('#f-search', 'ana');
  assert.equal(await page.locator('#t-people tr').count(), 1);
  assert.match(await page.textContent('#f-result'), /Showing 1 of 5/);
  await page.fill('#f-search', 'nobody@corp.example');
  assert.match(await page.textContent('#t-people'), /haven't been invited yet/);
  await page.fill('#f-search', '');
  await page.selectOption('#f-show', 'invited');
  assert.equal(await page.locator('#t-people tr').count(), 4);
  await page.selectOption('#f-show', 'all');
  await axe(page, 'team list filtered');

  // Remove someone (asked once, in the row), and make someone an admin.
  await page.click('#t-people tr:has-text("ana.one@corp.example") button[aria-label="Remove Ana One"]');
  await page.click('#t-people button:has-text("Yes, remove")');
  await page.waitForSelector('#p-ok:not([hidden])');
  assert.ok(member('ana.one@corp.example').removed_at);
  await page.waitForFunction(function () { return /4 of 5 seats used/.test(document.getElementById('t-seats').textContent); });
  await page.click('#t-people tr:has-text("new.person@corp.example") button:has-text("Make admin")');
  await page.waitForFunction(function () { return /is now an admin/.test(document.getElementById('p-ok').textContent); });
  assert.equal(member('new.person@corp.example').role, 'admin');

  // Tick several people and remove them together (then invite them back, as the next steps need them).
  await page.check('#t-people tr:has-text("ben.two@corp.example") input[type=checkbox]');
  await page.check('#t-people tr:has-text("existing@corp.example") input[type=checkbox]');
  assert.equal(await page.textContent('#t-remove-sel'), 'Remove selected (2)');
  await page.click('#t-remove-sel');
  assert.match(await page.textContent('#t-bulk-text'), /Remove 2 people\?/);
  await page.click('#t-bulk-yes');
  await page.waitForFunction(function () { return /2 people have been removed/.test(document.getElementById('p-ok').textContent); });
  assert.ok(member('ben.two@corp.example').removed_at);
  assert.ok(member('existing@corp.example').removed_at);
  await page.waitForFunction(function () { return /2 of 5 seats used/.test(document.getElementById('t-seats').textContent); });
  await page.fill('#i-list', 'ben.two@corp.example, Ben Two\nexisting@corp.example');
  await page.click('#invite-form button[type=submit]');
  await page.waitForFunction(function () { return !document.getElementById('i-send').disabled && /Send 2 invitations/.test(document.getElementById('i-send').textContent); });
  await page.click('#i-send');
  await page.waitForFunction(function () { return /4 of 5 seats used/.test(document.getElementById('t-seats').textContent); });
  assert.equal(member('ben.two@corp.example').removed_at, null);

  // Rename the team, and manage it without taking a seat.
  await page.fill('#t-name', 'Corp Learning');
  await page.click('#name-form button[type=submit]');
  await page.waitForFunction(function () { return document.getElementById('team-title').textContent === 'Corp Learning'; });
  await page.uncheck('#t-adminseat');
  await page.click('#seat-form button[type=submit]');
  await page.waitForFunction(function () { return /3 of 5 seats used/.test(document.getElementById('t-seats').textContent); });
  assert.equal(member(admin.email).learner, false);

  // The progress spreadsheet.
  S.state.progress.push({ user_id: existing.id, module_id: 'F1', status: 'completed', updated_at: new Date().toISOString() });
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#t-download')]);
  assert.match(download.suggestedFilename(), /^team-progress-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = require('node:fs').readFileSync(await download.path(), 'utf8');
  assert.match(csv, /Name,Email,Role,Status,Modules completed,Modules in plan,Progress \(%\),Last activity/);
  assert.match(csv, /New Person,new\.person@corp\.example,Admin,"Invited, not joined yet",,,,/);
  assert.doesNotMatch(csv, /ana\.one/);
  await axe(page, 'team after changes');

  // The person who already had an account logs in: the invitation links up and the modules open.
  const p2 = await newPage();
  await p2.goto(SITE + '/login.html?next=my-learning.html');
  await p2.fill('#l-email', existing.email);
  await p2.fill('#l-pass', existing.password);
  await p2.click('#login-form button[type=submit]');
  await p2.waitForSelector('#ml[aria-busy=false]');
  assert.match(await p2.textContent('#ml-plan'), /Workplace bundle/);
  assert.equal(await p2.isVisible('#ml-team'), false);
  await p2.goto(SITE + '/team.html');
  await p2.waitForSelector('#team-notice:not([hidden])');
  assert.match(await p2.textContent('#team-notice'), /Only team admins/);
});

test('the owner switches on a SCORM licence and sends an update notice; the customer downloads packages', async function () {
  const boss = { id: 'user-owner', email: 'owner@groundwork.example', password: 'a good password' };
  S.state.users.push(boss);
  S.state.owners.push({ user_id: boss.id });
  // Not the owner: refused.
  assert.equal((await fetch(SITE + '/api/owner', { headers: { Authorization: 'Bearer tok-user-corp-existing' } })).status, 403);
  // SCORM files are never served directly.
  assert.equal((await fetch(SITE + '/scorm-files/index.json')).status, 404);

  const page = await newPage();
  await page.goto(SITE + '/login.html?next=my-learning.html');
  await page.fill('#l-email', boss.email);
  await page.fill('#l-pass', boss.password);
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#ml-owner:not([hidden])');
  await page.click('#ml-owner');
  await page.waitForSelector('#owner[aria-busy=false]');
  for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); await axe(page, 'owner (' + scheme + ')'); }
  await page.emulateMedia({ colorScheme: 'light' });
  assert.equal(await page.isDisabled('#o-send'), true, 'no SCORM customers yet');

  await page.fill('#o-name', 'Big Org');
  await page.fill('#o-email', 'scorm.admin@big.example');
  await page.fill('#o-staff', '2000');
  await page.click('#o-scorm-form button[type=submit]');
  await page.waitForSelector('#os-ok:not([hidden])');
  const lic = S.state.scorm_licences[S.state.scorm_licences.length - 1];
  assert.equal(lic.staff_limit, 2000);
  const team = S.state.teams.find(function (t) { return t.id === lic.team_id; });
  assert.equal(team.name, 'Big Org');
  const adm = S.state.members.find(function (m) { return m.team_id === team.id; });
  assert.equal(adm.role, 'admin');
  assert.equal(adm.learner, false);
  assert.match(await page.textContent('#o-list'), /Big Org.*Active/);

  await page.waitForFunction(function () { return /This will go to 1 admin/.test(document.getElementById('o-release').textContent); });
  // Before the domain is set up, the email service refuses other addresses: a clear message, and it can be tried again.
  S.state.emailOnlyTo = 'owner@groundwork.example';
  await page.click('#o-send');
  await page.waitForSelector('#on-error:not([hidden])');
  assert.match(await page.textContent('#on-error'), /wouldn't send the notice\. Not sent to scorm\.admin@big\.example\. The email service said: 403/);
  assert.equal(S.state.notices.length, 0);
  assert.equal(await page.isDisabled('#o-send'), false);
  delete S.state.emailOnlyTo;
  const before = S.state.emails.length;
  await page.click('#o-send');
  await page.waitForSelector('#on-ok:not([hidden])');
  const notice = S.state.emails.slice(before);
  assert.deepEqual(notice.map(function (m) { return m.to; }), ['scorm.admin@big.example']);
  assert.match(notice[0].text, /What has changed:\n- First release/);
  assert.equal(await page.isDisabled('#o-send'), true, 'sent once only');
  await axe(page, 'owner after changes');

  // The customer's admin creates an account and downloads packages from the Team page.
  const p2 = await newPage();
  await p2.goto(SITE + '/signup.html?next=team.html');
  await signUp(p2, 'scorm.admin@big.example');
  await p2.waitForURL(/team(\.html)?$/);
  await p2.waitForSelector('#team[aria-busy=false]');
  await p2.waitForSelector('#scorm:not([hidden])');
  assert.equal(await p2.isVisible('#invite-card'), false, 'no web seats to invite people to');
  await p2.waitForSelector('#scorm-modules tr');
  assert.match(await p2.textContent('#scorm-lic'), /up to 2,000 staff/);
  assert.match(await p2.textContent('#scorm-releases'), /First release/);
  const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#scorm-pathways li:has-text("Foundations") button')]);
  assert.equal(dl.suggestedFilename(), 'Groundwork-Foundations-pathway-SCORM2004.zip');
  const zip = require('node:fs').readFileSync(await dl.path());
  assert.equal(zip.readUInt32LE(0), 0x04034b50, 'a real zip file');
  const logged = S.state.downloads.filter(function (d) { return d.team_id === team.id; });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].email, 'scorm.admin@big.example');
  await axe(p2, 'team with SCORM');

  // A module changed after the last download is marked "Updated".
  S.state.downloads.push({ team_id: team.id, module_id: 'F1', file: 'Groundwork-F1-v1-SCORM2004.zip', at: '2026-01-01T00:00:00Z' });
  logged[0].at = '2026-01-01T00:00:00Z';
  await p2.reload();
  await p2.waitForSelector('#scorm-modules tr');
  assert.match(await p2.textContent('#scorm-modules tr:has-text("F1 ")'), /Updated/);

  // Someone with no SCORM licence can't download.
  const other = await fetch(SITE + '/api/team/scorm/file?team=team-corp&f=Groundwork-F1-v1-SCORM2004.zip', { headers: { Authorization: 'Bearer tok-user-corp-admin' } });
  assert.equal(other.status, 403);
  // An expired licence stops downloads.
  lic.ends_on = '2026-01-31';
  const r = await fetch(SITE + '/api/team/scorm/file?team=' + team.id + '&f=Groundwork-F1-v1-SCORM2004.zip', { headers: { Authorization: 'Bearer tok-' + S.state.users.find(function (u) { return u.email === 'scorm.admin@big.example'; }).id } });
  assert.equal(r.status, 403);
});

test('team admins see reports by pathway, module and person, with dates and spreadsheets', async function () {
  const admin = { id: 'user-rep-admin', email: 'boss@rep.example', password: 'a good password' };
  const a = { id: 'user-rep-a', email: 'aroha@rep.example' }, b = { id: 'user-rep-b', email: 'ben@rep.example' };
  S.state.users.push(admin, a, b);
  S.state.teams.push({ id: 'team-rep', name: 'Rep Team' });
  S.state.licences.push({ id: 'lic-rep', team_id: 'team-rep', plan: 'foundations', seats: 5, status: 'active', renews_at: new Date(Date.now() + 100 * 86400000).toISOString() });
  [[admin, 'admin', false, ''], [a, 'learner', true, 'Aroha Ngata'], [b, 'learner', true, 'Ben Smith']].forEach(function (x) {
    S.state.members.push({ team_id: 'team-rep', email: x[0].email, user_id: x[0].id, role: x[1], learner: x[2], name: x[3], invited_at: new Date().toISOString(), removed_at: null });
  });
  S.state.progress.push(
    { user_id: a.id, module_id: 'F1', status: 'completed', passed: true, score: 0.8, completed_at: '2026-10-05T01:00:00Z', updated_at: '2026-10-05T01:00:00Z' },
    { user_id: a.id, module_id: 'F2', status: 'completed', passed: true, score: 1, completed_at: '2026-11-20T01:00:00Z', updated_at: '2026-11-20T01:00:00Z' },
    { user_id: b.id, module_id: 'F1', status: 'incomplete', updated_at: '2026-11-21T01:00:00Z' },
    { user_id: b.id, module_id: 'P1', status: 'completed', score: 0.5, completed_at: '2026-11-21T01:00:00Z', updated_at: '2026-11-21T01:00:00Z' }   // not in a Foundations plan
  );
  const page = await newPage();
  await page.goto(SITE + '/login.html?next=team.html');
  await page.fill('#l-email', admin.email);
  await page.fill('#l-pass', admin.password);
  await page.click('#login-form button[type=submit]');
  await page.waitForSelector('#t-reports-link:not([hidden])');
  await page.click('#t-reports-link a');
  await page.waitForURL(/reports(\.html)?\?team=team-rep/);
  await page.waitForSelector('#reports[aria-busy=false]');
  assert.match(await page.textContent('#r-lede'), /2 people have a seat, across 8 modules/);
  const f1 = await page.textContent('#r-mod tr:has-text("F1 ")');
  assert.match(f1.replace(/\s+/g, ' '), /F1 .*1 ?1 ?0 ?80%/);
  assert.doesNotMatch(await page.textContent('#r-mod'), /P1/);
  assert.match(await page.textContent('#r-path'), /Foundations/);
  for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); await axe(page, 'reports (' + scheme + ')'); }
  await page.emulateMedia({ colorScheme: 'light' });

  // Dates: only November's finishes count.
  await page.fill('#r-from', '2026-11-01');
  await page.click('#r-range button[type=submit]');
  await page.waitForFunction(function () { return /from/.test(document.getElementById('r-range-note').textContent); });
  assert.match((await page.textContent('#r-mod tr:has-text("F1 ")')).replace(/\s+/g, ' '), /F1 .*0 ?1 ?0 ?–/);
  await page.click('#r-clear');

  await page.selectOption('#r-who', 'aroha@rep.example');
  assert.match(await page.textContent('#r-person-sum'), /Aroha Ngata: 2 of 8 modules finished \(25%\)/);
  assert.match(await page.textContent('#r-person'), /Finished.*100%/);

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-csv="person"]')]);
  const csv = require('node:fs').readFileSync(await dl.path(), 'utf8');
  assert.match(csv, /Aroha Ngata,aroha@rep\.example,F1 [^,]*,Finished,2026-10-05,80/);
  assert.match(csv, /Ben Smith,ben@rep\.example,F1 [^,]*,Part way,,/);
  await axe(page, 'reports after');

  // A learner can't see the reports.
  assert.equal((await fetch(SITE + '/api/team/report', { headers: { Authorization: 'Bearer tok-' + a.id } })).status, 403);
});

test('a school licence covers 100 staff, and a big Workplace bundle comes with the toolkit', async function () {
  const page = await newPage();
  await page.goto(SITE + '/pricing.html?add=full');
  await page.fill('#seats', '50');
  assert.equal(await page.isVisible('#kit-bonus'), true);
  // Volume pricing: from 250 learners, 25% off, bigger than the founding offer, so it's used from the start.
  await page.fill('#seats', '250');
  assert.match(await page.textContent('#discount-label'), /25% for 250 or more learners/);
  assert.equal(await page.textContent('#total'), 'US$18,562.50');            // 250 × US$99, less 25%
  assert.equal(await page.isVisible('#renew-note'), false);
  await page.click('#school-buy');
  await page.waitForURL(/signup(\.html)?\?/);
  await signUp(page, 'head@school.example');
  await page.waitForURL(/pricing(\.html)?\?school=1/);
  await page.click('#school-buy');
  await page.waitForURL(FAKE + '/stripe/pay');
  const c = S.state.checkouts[S.state.checkouts.length - 1].form;
  assert.equal(c['line_items[0][price]'], 'price_gw_educators_school_year_150000');
  assert.equal(c['line_items[0][quantity]'], '1');
  assert.equal(c['metadata[plans]'], 'educators-school');

  const head = S.state.users.find(function (u) { return u.email === 'head@school.example'; });
  assert.equal((await signed({ type: 'checkout.session.completed', data: { object: {
    id: 'cs_school', mode: 'subscription', subscription: 'sub_school', customer: 'cus_school', client_reference_id: head.id,
    customer_email: 'head@school.example', metadata: { plans: 'educators-school', seats: '100' }
  } } })).status, 200);
  const lic = S.state.licences.find(function (l) { return l.stripe_subscription === 'sub_school'; });
  assert.equal(lic.seats, 100);
  assert.deepEqual(S.planOf(head.id), ['educators-school']);

  // 50 bundle seats: the toolkit is added to the buyer's purchases.
  assert.equal((await signed({ type: 'checkout.session.completed', data: { object: {
    id: 'cs_big', mode: 'subscription', subscription: 'sub_big', customer: 'cus_big', client_reference_id: head.id,
    customer_email: 'head@school.example', metadata: { plans: 'full', seats: '50' }
  } } })).status, 200);
  assert.ok(S.state.purchases.some(function (p) { return p.user_id === head.id && p.item === 'toolkit'; }));
});
