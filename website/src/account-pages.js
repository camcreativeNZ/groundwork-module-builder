'use strict';
// Account pages: log in, create an account, reset a password, My learning and the module player.
// The pages are static. account.js (in the browser) talks to the login service and fills them in.
const { esc } = require('./layout');
const { pageHead } = require('./pages');
const { PATHWAYS } = require('./home');

// The parts every account form shares: a message area for errors and a status area for good news.
function messages(prefix) {
  return `<p class="form-error" id="${prefix}-error" role="alert" hidden></p>
    <p class="form-ok" id="${prefix}-ok" role="status" hidden></p>`;
}

function login() {
  return pageHead('', 'Log in to Groundwork', '') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow">
  <form class="form" id="login-form" novalidate>
    <label for="l-email">Email<input id="l-email" name="email" type="email" autocomplete="email" required></label>
    <label for="l-pass">Password<input id="l-pass" name="password" type="password" autocomplete="current-password" required></label>
    ${messages('l')}
    <button class="btn btn-primary" type="submit">Log in</button>
    <p class="small-note"><a href="reset.html">Forgot your password?</a></p>
    <p class="small-note">New to Groundwork? <a href="signup.html" data-keep-next>Create an account</a></p>
  </form>
</div></section>`;
}

function signup() {
  return pageHead('', 'Create your account', 'Use the email address you want your certificates and receipts sent to.') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow">
  <form class="form" id="signup-form" novalidate>
    <label for="s-email">Email<input id="s-email" name="email" type="email" autocomplete="email" required></label>
    <label for="s-pass">Password <span class="opt">(at least 8 characters)</span><input id="s-pass" name="password" type="password" autocomplete="new-password" minlength="8" required></label>
    ${messages('s')}
    <button class="btn btn-primary" type="submit">Create account</button>
    <p class="small-note">Already have an account? <a href="login.html" data-keep-next>Log in</a></p>
    <p class="small-note">By creating an account you agree to our <a href="terms.html">terms</a> and <a href="privacy.html">privacy policy</a>.</p>
  </form>
</div></section>`;
}

function reset() {
  return pageHead('', 'Reset your password', '') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow">
  <form class="form" id="reset-form" novalidate>
    <p>Enter your email address and we'll send you a link to choose a new password.</p>
    <label for="r-email">Email<input id="r-email" name="email" type="email" autocomplete="email" required></label>
    ${messages('r')}
    <button class="btn btn-primary" type="submit">Send reset link</button>
  </form>
  <form class="form" id="newpass-form" novalidate hidden>
    <p>Choose a new password for your account.</p>
    <label for="n-pass">New password <span class="opt">(at least 8 characters)</span><input id="n-pass" name="password" type="password" autocomplete="new-password" minlength="8" required></label>
    ${messages('n')}
    <button class="btn btn-primary" type="submit">Save new password</button>
  </form>
</div></section>`;
}

// My learning: every module, grouped by pathway. account.js marks what is open, started and finished.
function myLearning(modules) {
  const groups = PATHWAYS.map(function (p) {
    const list = modules.filter(function (m) { return m.level === p.level; });
    const items = list.map(function (m) {
      const aid = m.jobAid ? `<a class="ml-aid" href="learn/${m.id}/assets/${esc(m.jobAid)}" hidden>Job aid<span class="visually-hidden"> for ${m.id} (PDF)</span></a>` : '';
      return `<li class="ml-item" data-id="${m.id}">
        <span class="mid">${m.id}</span>
        <span class="ml-title">${esc(m.title)}<small>${m.minutes} min</small></span>
        <span class="ml-status" data-status>Not started</span>
        <span class="ml-actions"><a class="btn btn-secondary btn-sm" href="play.html?m=${m.id}" data-open hidden>Start<span class="visually-hidden"> ${m.id}</span></a>${aid}<span class="ml-locked" data-locked hidden>Full suite</span></span>
      </li>`;
    }).join('');
    return `<section class="ml-group" aria-labelledby="ml-${p.slug}">
    <div class="ml-group-head"><h2 class="h3" id="ml-${p.slug}">${esc(p.level)}</h2><p class="ml-count" data-count="${esc(p.level)}"></p></div>
    <ol class="ml-list">${items}</ol>
  </section>`;
  }).join('');
  return `<section class="page-head"><div class="wrap">
  <p class="eyebrow" id="ml-who">My learning</p>
  <h1>My learning</h1>
  <p class="lede" id="ml-plan">Loading your modules…</p>
  <p id="ml-team" hidden><a class="btn btn-secondary" href="team.html">Manage your team</a></p>
</div></section>
<section class="band" style="padding-top:1rem"><div class="wrap">
  <div class="notice" id="ml-notice" role="status" hidden></div>
  <div class="ml" id="ml" aria-busy="true">${groups}</div>
  <p class="small-note"><button class="link-btn" type="button" id="sign-out">Log out</button></p>
</div></section>`;
}

// The player page. account.js connects the module's progress saving to your account, then loads it.
function play() {
  return `<section class="page-head tight"><div class="wrap">
  <p class="eyebrow"><a href="my-learning.html">My learning</a></p>
  <h1 id="play-title">Loading module…</h1>
</div></section>
<section class="band" style="padding-top:0"><div class="wrap">
  <div class="notice" id="play-notice" role="status" hidden></div>
  <div class="player-frame" id="play-frame" hidden>
    <iframe id="play-iframe" title="Module (interactive)"></iframe>
  </div>
  <div class="player-bar">
    <p class="small-note" id="play-saved" aria-live="polite">Your progress is saved as you go.</p>
    <a class="btn btn-secondary" href="my-learning.html">Back to My learning</a>
  </div>
</div></section>`;
}

// The Team page, for team admins. team.js (in the browser) fills it in from /api/team.
function team() {
  const stat = function (id, label) {
    return `<li class="stat"><span class="stat-num" id="${id}">–</span><span class="stat-label">${label}</span></li>`;
  };
  return `<section class="page-head"><div class="wrap">
  <p class="eyebrow"><a href="my-learning.html">My learning</a></p>
  <h1 id="team-title">Your team</h1>
  <p class="lede" id="team-plan">Loading your team…</p>
  <label class="team-pick" for="team-pick" hidden>Team<select id="team-pick"></select></label>
</div></section>
<section class="band" style="padding-top:1rem"><div class="wrap team" id="team" aria-busy="true">
  <div class="notice" id="team-notice" role="status" hidden></div>

  <section class="team-card" aria-labelledby="glance-h">
    <h2 class="h3" id="glance-h">At a glance</h2>
    <div class="seat-line"><p><strong id="t-seats">–</strong></p><div class="seatbar" aria-hidden="true"><span id="t-seatbar" style="width:0"></span></div></div>
    <ul class="stats">
      ${stat('t-invited', 'Invited, not joined yet')}
      ${stat('t-started', 'Started')}
      ${stat('t-finished', 'Finished')}
      ${stat('t-average', 'Average progress')}
    </ul>
    <div id="t-nudge" hidden><h3 class="h4">Not started yet</h3><p class="small-note">You may want to remind these people.</p><ul class="nudge-list" id="t-nudge-list"></ul></div>
  </section>

  <section class="team-card" aria-labelledby="people-h">
    <div class="card-head"><h2 class="h3" id="people-h">People</h2>
      <button class="btn btn-secondary btn-sm" type="button" id="t-download">Download progress (spreadsheet)</button></div>
    ${messages('p')}
    <div class="table-scroll"><table class="data people">
      <caption class="visually-hidden">Everyone on your team, with their progress</caption>
      <thead><tr><th scope="col">Person</th><th scope="col">Status</th><th scope="col" class="num">Progress</th><th scope="col">Last active</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody id="t-people"></tbody>
    </table></div>
  </section>

  <section class="team-card" aria-labelledby="invite-h">
    <h2 class="h3" id="invite-h">Invite people</h2>
    <form class="form" id="invite-form" novalidate>
      <label for="i-list">Email addresses <span class="opt">(one per line; to add a name, put it after a comma, for example: sam.lee@example.com, Sam Lee)</span>
        <textarea id="i-list" name="list" rows="4" autocomplete="off"></textarea></label>
      <label for="i-file">Or upload a spreadsheet <span class="opt">(a CSV file with an email column and, if you like, a name column). <a href="team-invite-template.csv" download>Download a blank template</a></span>
        <input id="i-file" name="file" type="file" accept=".csv,text/csv"></label>
      ${messages('i')}
      <button class="btn btn-primary" type="submit">Check the list</button>
    </form>
    <div id="i-preview" class="preview" hidden>
      <h3 class="h4" id="i-preview-h" tabindex="-1">Check before sending</h3>
      <p id="i-summary"></p>
      <div class="table-scroll" id="i-problems-wrap" hidden><table class="data">
        <caption>Rows that won't be invited</caption>
        <thead><tr><th scope="col" class="num">Row</th><th scope="col">Email</th><th scope="col">Problem</th></tr></thead>
        <tbody id="i-problems"></tbody>
      </table></div>
      ${messages('ic')}
      <p class="btn-row"><button class="btn btn-primary" type="button" id="i-send">Invite</button>
        <button class="btn btn-secondary" type="button" id="i-cancel">Start again</button></p>
    </div>
  </section>

  <section class="team-card" aria-labelledby="seats-h">
    <h2 class="h3" id="seats-h">Add seats</h2>
    <p>Extra seats are added to your current subscription. You pay for the rest of this year now, and all your seats renew together. Seats can be reduced at renewal.</p>
    <form class="form inline-form" id="seats-form" novalidate>
      <label for="s-add">Seats to add<input id="s-add" name="add" type="number" min="1" max="498" step="1" value="1" inputmode="numeric"></label>
      <button class="btn btn-secondary" type="submit">Check the price</button>
    </form>
    <div id="s-quote" class="preview" hidden>
      <p id="s-quote-text" tabindex="-1"></p>
      <p class="btn-row"><button class="btn btn-primary" type="button" id="s-pay">Confirm and pay</button>
        <button class="btn btn-secondary" type="button" id="s-cancel">Cancel</button></p>
    </div>
    ${messages('sa')}
  </section>

  <section class="team-card" aria-labelledby="settings-h">
    <h2 class="h3" id="settings-h">Team settings</h2>
    <form class="form inline-form" id="name-form" novalidate>
      <label for="t-name">Team name<input id="t-name" name="name" type="text" maxlength="80" autocomplete="organization"></label>
      <button class="btn btn-secondary" type="submit">Save name</button>
    </form>
    ${messages('tn')}
    <form class="form" id="seat-form" novalidate>
      <label class="check" for="t-adminseat"><input id="t-adminseat" name="adminSeat" type="checkbox"> I take a seat myself, so I can do the modules too</label>
      <button class="btn btn-secondary" type="submit">Save</button>
    </form>
    ${messages('ts')}
  </section>
</div></section>`;
}

module.exports = { login, signup, reset, myLearning, play, team };
