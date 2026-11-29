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

  <section class="team-card guide" aria-labelledby="guide-h">
    <h2 class="h3" id="guide-h">How to use this page</h2>
    <ol class="steps">
      <li><strong><a href="#invite-h">Invite your people.</a></strong> Add their work email addresses, or upload a spreadsheet. Each person uses one seat.</li>
      <li><strong>They create an account.</strong> Each person gets an email with a link. They sign up with the same email address you entered, and their modules open straight away.</li>
      <li><strong><a href="#glance-h">Follow their progress.</a></strong> See who has started and finished, and download a spreadsheet for your records.</li>
      <li><strong><a href="#people-h">Check who's on your team.</a></strong> See everyone you have invited, and whether they have joined yet. Search by name or email before you invite someone.</li>
      <li><strong>Keep the team up to date.</strong> Remove people who leave to free their seat, and <a href="#seats-h">add seats</a> when you need more.</li>
    </ol>
  </section>

  <section class="team-card" aria-labelledby="glance-h">
    <h2 class="h3" id="glance-h" tabindex="-1">At a glance</h2>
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
    <div class="card-head"><h2 class="h3" id="people-h" tabindex="-1">Who's on your team</h2>
      <button class="btn btn-secondary btn-sm" type="button" id="t-download">Download progress (spreadsheet)</button></div>
    <p id="t-count"></p>
    <div class="filters">
      <label for="f-search">Find a person<input id="f-search" type="search" autocomplete="off" placeholder="Name or email"></label>
      <label for="f-show">Show<select id="f-show">
        <option value="all">Everyone</option>
        <option value="invited">Invited, not joined yet</option>
        <option value="joined">Joined</option>
        <option value="admin">Admins</option>
      </select></label>
    </div>
    <p class="small-note" id="f-result" role="status"></p>
    <p class="small-note">To remove someone who has left, select the bin on their row, then confirm. To remove several people at once, tick them and select <strong>Remove selected</strong>. Their seat is free again straight away. <strong>Make admin</strong> lets someone else manage the team with you.</p>
    <div class="bulk" id="t-bulk">
      <button class="btn btn-secondary btn-sm" type="button" id="t-remove-sel" disabled>Remove selected</button>
      <span id="t-bulk-confirm" hidden><span class="confirm-text" id="t-bulk-text"></span>
        <button class="btn btn-primary btn-sm" type="button" id="t-bulk-yes">Yes, remove</button>
        <button class="btn btn-secondary btn-sm" type="button" id="t-bulk-no">Cancel</button></span>
    </div>
    ${messages('p')}
    <div class="table-scroll"><table class="data people">
      <caption class="visually-hidden">Everyone on your team, with their progress</caption>
      <thead><tr><th scope="col" class="pick"><input type="checkbox" id="t-all" aria-label="Select everyone shown"></th><th scope="col">Person</th><th scope="col">Status</th><th scope="col" class="num">Progress</th><th scope="col">Last active</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody id="t-people"></tbody>
    </table></div>
  </section>

  <section class="team-card" aria-labelledby="invite-h">
    <h2 class="h3" id="invite-h" tabindex="-1">Invite people</h2>
    <ol class="steps steps-sm">
      <li>Type the email addresses below, or upload a spreadsheet (CSV file).</li>
      <li>Select <strong>Check the list</strong>. Nothing is sent yet. Anyone already on your team, or already invited, is skipped, so no one gets two invitations.</li>
      <li>Look over the results that appear, then select <strong>Send invitations</strong>.</li>
    </ol>
    <form class="form" id="invite-form" novalidate>
      <label for="i-list">Email addresses <span class="opt">(one per line; to add a name, put it after a comma, for example: sam.lee@example.com, Sam Lee)</span>
        <textarea id="i-list" name="list" rows="4" autocomplete="off"></textarea></label>
      <label for="i-file">Or upload a spreadsheet <span class="opt">(a CSV file with an email column and, if you like, a name column). <a href="team-invite-template.csv" download>Download a blank template</a></span>
        <input id="i-file" name="file" type="file" accept=".csv,text/csv"></label>
      ${messages('i')}
      <button class="btn btn-primary" type="submit">Check the list</button>
      <p class="small-note">Nothing is sent until you confirm in the next step.</p>
    </form>
    <div id="i-preview" class="preview" hidden>
      <h3 class="h4" id="i-preview-h" tabindex="-1">Last step: check the list, then send</h3>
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
    <h2 class="h3" id="seats-h" tabindex="-1">Add seats</h2>
    <p>Extra seats are added to your current subscription. You pay for the rest of this year now, and all your seats renew together. Seats can be reduced at renewal.</p>
    <ol class="steps steps-sm">
      <li>Choose how many seats to add, then select <strong>Check the price</strong>. You aren't charged yet.</li>
      <li>If the price is right, select <strong>Confirm and pay</strong>. The card on your account is charged and you get a receipt by email.</li>
    </ol>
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
