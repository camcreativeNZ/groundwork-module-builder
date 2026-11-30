'use strict';
// Checks for the website server's small helpers: which plan opens which module, cookies and Stripe signatures.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const lib = () => import(pathToFileURL(path.join(__dirname, '..', 'website', 'worker', 'lib.js')).href);

test('Foundations opens only F modules; the full suite opens all; no plan opens nothing', async () => {
  const { planAllows } = await lib();
  assert.equal(planAllows('foundations', 'F1'), true);
  assert.equal(planAllows('foundations', 'F8'), true);
  assert.equal(planAllows('foundations', 'P1'), false);
  assert.equal(planAllows('full', 'L4'), true);
  assert.equal(planAllows('full', 'P10'), true);
  assert.equal(planAllows('full', 'W10'), true);
  assert.equal(planAllows('foundations', 'W1'), false);
  assert.equal(planAllows('full', 'D1'), false);                         // Building with Claude is sold separately
  assert.equal(planAllows(['full', 'building'], 'D1'), true);
  assert.equal(planAllows(['safe'], 'S4'), true);
  assert.equal(planAllows(['safe'], 'W1'), false);
  assert.equal(planAllows([], 'F1'), false);
  assert.equal(planAllows(null, 'F1'), false);
  assert.equal(planAllows('full', '../etc'), false);
  assert.equal(planAllows('full', ''), false);
});

test('readCookie finds the login cookie among others', async () => {
  const { readCookie } = await lib();
  assert.equal(readCookie('a=1; gw_session=abc%20def; b=2', 'gw_session'), 'abc def');
  assert.equal(readCookie('x_gw_session=nope', 'gw_session'), null);
  assert.equal(readCookie(null, 'gw_session'), null);
});

function sign(payload, secret, t) {
  const v1 = crypto.createHmac('sha256', secret).update(t + '.' + payload).digest('hex');
  return 't=' + t + ',v1=' + v1;
}

test('Stripe signatures: good ones pass, wrong, old or missing ones fail', async () => {
  const { verifyStripeSignature } = await lib();
  const now = Date.now();
  const t = Math.floor(now / 1000);
  const body = '{"type":"checkout.session.completed"}';
  assert.equal(await verifyStripeSignature(body, sign(body, 'whsec_test', t), 'whsec_test', now), true);
  assert.equal(await verifyStripeSignature(body + ' ', sign(body, 'whsec_test', t), 'whsec_test', now), false);
  assert.equal(await verifyStripeSignature(body, sign(body, 'whsec_other', t), 'whsec_test', now), false);
  assert.equal(await verifyStripeSignature(body, sign(body, 'whsec_test', t - 600), 'whsec_test', now), false);
  assert.equal(await verifyStripeSignature(body, null, 'whsec_test', now), false);
  assert.equal(await verifyStripeSignature(body, sign(body, 'whsec_test', t), '', now), false);
  // Stripe may send two v1 signatures while a secret is being changed; either may match.
  const two = sign(body, 'whsec_test', t) + ',v1=' + '0'.repeat(64);
  assert.equal(await verifyStripeSignature(body, two, 'whsec_test', now), true);
});

test('checking an invite list: good rows, wrong emails, repeats, people already on the team and seats', async () => {
  const { checkInvites } = await lib();
  const members = [{ email: 'on@team.example' }, { email: 'gone@team.example', removed_at: '2026-01-01' }];
  const r = checkInvites([
    { email: ' New@Team.example ', name: '  Sam   Lee ' }, { email: 'bad' }, { email: 'new@team.example' },
    { email: 'on@team.example' }, { email: 'gone@team.example' }, { email: '' }
  ], members, 1);
  assert.deepEqual(r.rows.map((x) => x.problem), [null, 'Email address looks wrong', 'Listed more than once', 'Already on the team', null, 'No email address']);
  assert.equal(r.rows[0].email, 'new@team.example');
  assert.equal(r.rows[0].name, 'Sam Lee');
  assert.equal(r.rows[4].returning, true);
  assert.equal(r.ready, 2);
  assert.equal(r.needMore, 1);
  assert.equal(checkInvites(new Array(1001).fill({ email: 'a@b.co' }), [], 5).tooMany, true);
});

test('progress counts only modules in the plan, and spreadsheet cells are safe', async () => {
  const { memberProgress, toCsv } = await lib();
  const p = memberProgress([
    { module_id: 'F1', status: 'completed', updated_at: '2026-11-01' }, { module_id: 'F2', status: 'incomplete', updated_at: '2026-11-03' },
    { module_id: 'P1', status: 'completed', updated_at: '2026-11-05' }
  ], ['F1', 'F2', 'F3', 'F4']);
  assert.deepEqual(p, { completed: 1, started: 2, total: 4, percent: 25, last: '2026-11-03' });
  assert.equal(toCsv([['a', 'b, c', 'say "hi"', '=SUM(A1)', null]]), 'a,"b, c","say ""hi""",\'=SUM(A1),\r\n');
});

test('cart: tidies the courses and gives 10% off two or more', async () => {
  const { cart, cartTotal, planAllows } = await lib();
  assert.deepEqual(cart(['full']), { plans: ['full'], discount: 0 });
  assert.deepEqual(cart(['building', 'full', 'essentials', 'full', 'nonsense']), { plans: ['full', 'building'], discount: 10 });
  assert.deepEqual(cart(['foundations', 'essentials']), { plans: ['foundations', 'essentials'], discount: 10 });
  assert.deepEqual(cart(['full', 'safe']), { plans: ['full'], discount: 0 });   // the full suite includes Safe AI Use
  assert.deepEqual(cart(['foundations', 'claude']), { plans: ['claude'], discount: 0 });   // Using Claude at work includes Foundations
  assert.deepEqual(cart(['claude', 'full']), { plans: ['full'], discount: 0 });
  assert.deepEqual(cart(['claude', 'safe']), { plans: ['claude', 'safe'], discount: 10 });
  assert.equal(cartTotal(['claude'], 10).total, 390);
  assert.equal(planAllows('claude', 'L6'), true);
  assert.equal(planAllows('claude', 'W1'), false);
  assert.deepEqual(cart('full'), { plans: [], discount: 0 });
  assert.deepEqual(cartTotal(['full', 'building'], 3), { before: 684, discount: 10, total: 615.6 });
  assert.deepEqual(cart(['educators-school', 'safe']), { plans: ['safe'], discount: 0 });   // a school licence is bought on its own
  assert.equal(planAllows(['educators-school'], 'E6'), true);
  assert.deepEqual(cartTotal(['safe'], 7), { before: 175, discount: 0, total: 175 });
  assert.equal(cartTotal(['full'], 100).discount, 15);                       // volume: 100 or more learners
  assert.equal(cartTotal(['full', 'building'], 250).discount, 35);           // 10% multi-course + 25% volume
});
