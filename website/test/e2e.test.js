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
    STRIPE_PRICE_FULL: 'price_full_test', STRIPE_PRICE_FOUNDATIONS: 'price_foundations_test'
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

test('buy the full suite, then learn and save progress', async function () {
  const page = await newPage();
  await page.goto(SITE + '/pricing.html');
  await page.selectOption('#plan', 'full');
  await page.fill('#seats', '3');
  await page.click('#checkout button[type=submit]');
  await page.waitForURL(/signup(\.html)?\?/);
  await axe(page, 'signup');
  await signUp(page, 'buyer@example.com');
  await page.waitForURL(/pricing(\.html)?\?buy=1/);
  assert.equal(await page.inputValue('#seats'), '3');
  assert.equal(await page.inputValue('#plan'), 'full');
  await page.click('#checkout button[type=submit]');
  await page.waitForURL(FAKE + '/stripe/pay');
  const c = S.state.checkouts[0].form;
  assert.equal(c['line_items[0][price]'], 'price_full_test');
  assert.equal(c['line_items[0][quantity]'], '3');
  assert.equal(c.customer_email, 'buyer@example.com');

  // Stripe tells our server the payment went through.
  const buyer = S.state.users.find(function (u) { return u.email === 'buyer@example.com'; });
  const event = { type: 'checkout.session.completed', data: { object: {
    mode: 'subscription', subscription: 'sub_1', customer: 'cus_1', client_reference_id: buyer.id,
    customer_email: 'buyer@example.com', metadata: { plan: 'full', seats: '3' }
  } } };
  assert.equal((await signed(event)).status, 200);
  assert.equal((await signed(event)).status, 200);                    // sent twice: still one licence
  assert.equal(S.state.licences.length, 1);
  assert.equal(S.state.licences[0].seats, 3);
  assert.equal(S.state.members[0].role, 'admin');
  assert.equal(S.planOf(buyer.id), 'full');

  await page.goto(SITE + '/my-learning.html?paid=1');
  await page.waitForSelector('#ml[aria-busy=false]');
  assert.match(await page.textContent('#ml-plan'), /Full suite/);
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
  assert.equal(S.planOf(buyer.id), null);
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

test('course pages are accessible, links work, and "tell me when it\'s ready" emails Groundwork', async function () {
  const pages = ['/', '/courses.html', '/pricing.html', '/for-educators.html', '/for-small-business.html',
    '/courses/ai-at-work-essentials.html', '/courses/safe-ai-use.html', '/courses/leading-ai-at-work.html',
    '/courses/ai-for-small-business.html', '/courses/ai-for-educators.html', '/courses/building-with-claude.html',
    '/courses/ai-rollout-toolkit.html'];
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
  // Coming-soon courses show no price, and the full suite leaves out Building with Claude.
  await page.goto(SITE + '/courses/building-with-claude.html');
  assert.doesNotMatch(await page.textContent('main'), /US\$|\$\d/);
  assert.match(await page.textContent('main'), /separate from the full suite/);

  const before = S.state.emails.length;
  await page.goto(SITE + '/courses/ai-for-educators.html');
  await page.click('#interest button[type=submit]');
  await page.waitForSelector('#interest-error:not([hidden])');
  await page.fill('#interest-email', 'teacher@example.com');
  await page.click('#interest button[type=submit]');
  await page.waitForSelector('#interest-ok:not([hidden])');
  assert.equal(S.state.emails.length, before + 1);
  const m = S.state.emails[before];
  assert.equal(m.to, 'camcreative@icloud.com');
  assert.equal(m.reply_to, 'teacher@example.com');
  assert.match(m.subject, /AI for Educators/);
  await axe(page, 'interest sent');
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
  await page.click('#ml-team a');
  await page.waitForURL(/team(\.html)?$/);
  await page.waitForSelector('#team[aria-busy=false]');
  assert.equal(await page.textContent('#t-seats'), '1 of 3 seats used (2 free)');
  assert.match(await page.textContent('#team-plan'), /Full suite plan\. Renews on/);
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
  assert.equal(S.state.stripeUpdates[0].proration_behavior, 'always_invoice');
  assert.equal(S.state.stripeUpdates[0].payment_behavior, 'pending_if_incomplete');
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
  assert.match(await p2.textContent('#ml-plan'), /Full suite/);
  assert.equal(await p2.isVisible('#ml-team'), false);
  await p2.goto(SITE + '/team.html');
  await p2.waitForSelector('#team-notice:not([hidden])');
  assert.match(await p2.textContent('#team-notice'), /Only team admins/);
});
