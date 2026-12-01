'use strict';
// Account pages: log in, create an account, reset a password, My learning and the module player.
// The pages are static. account.js (in the browser) talks to the login service and fills them in.
const { esc } = require('./layout');
const { pageHead } = require('./pages');
const { PATHWAYS } = require('./home');
const { COURSES } = require('./catalogue');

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
  // The Claude pathways, then each other live course as one group.
  const others = COURSES.filter(function (c) { return c.live && c.level; }).map(function (c) { return { level: c.level, slug: c.slug }; });
  const groups = PATHWAYS.concat(others).map(function (p) {
    const list = modules.filter(function (m) { return m.level === p.level; });
    const items = list.map(function (m) {
      const aid = m.jobAid ? `<a class="ml-aid" href="learn/${m.id}/assets/${esc(m.jobAid)}" hidden>Job aid<span class="visually-hidden"> for ${m.id} (PDF)</span></a>` : '';
      return `<li class="ml-item" data-id="${m.id}">
        <span class="mid">${m.id}</span>
        <span class="ml-title">${esc(m.title)}<small>${m.minutes} min</small></span>
        <span class="ml-status" data-status>Not started</span>
        <span class="ml-actions"><a class="btn btn-secondary btn-sm" href="play.html?m=${m.id}" data-open hidden>Start<span class="visually-hidden"> ${m.id}</span></a>${aid}<span class="ml-locked" data-locked hidden>Not in your plan</span></span>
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
  <p class="btn-row"><a class="btn btn-secondary" id="ml-team" href="team.html" hidden>Manage your team</a><a class="btn btn-secondary" id="ml-owner" href="owner.html" hidden>Owner page</a></p>
</div></section>
<section class="band" style="padding-top:1rem"><div class="wrap">
  <div class="notice" id="ml-notice" role="status" hidden></div>
  <section class="note-card ml-kit" id="ml-purchases" aria-labelledby="ml-kit-h" hidden>
    <h2 class="h3" id="ml-kit-h">Your AI Rollout Toolkit</h2>
    <p>Policy template, rollout plan, briefing script, slides and more, as Word, PowerPoint and PDF files. <span id="ml-kit-updates"></span></p>
    <button class="btn btn-secondary btn-sm" type="button" id="ml-kit-download">Download the toolkit (zip)</button>
  </section>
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
    <p id="t-reports-link" hidden><a href="reports.html">See detailed reports</a>: progress by module, by person and by pathway.</p>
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

  <section class="team-card" id="invite-card" aria-labelledby="invite-h">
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

  <section class="team-card" id="scorm" aria-labelledby="scorm-h" hidden>
    <h2 class="h3" id="scorm-h" tabindex="-1">SCORM downloads</h2>
    <p id="scorm-lic"></p>
    <ol class="steps steps-sm">
      <li>Download a whole pathway, or single modules.</li>
      <li>Upload each module to your LMS as a SCORM 2004 package. A pathway file holds one package per module.</li>
      <li>Follow the <a href="scorm-guide.html">LMS set-up guide</a> for the right settings, and test one module before you open it to staff.</li>
    </ol>
    ${messages('sc')}
    <div id="scorm-changes" hidden>
      <h3 class="h4">What's changed</h3>
      <ul class="releases" id="scorm-releases"></ul>
    </div>
    <h3 class="h4">Whole pathways</h3>
    <ul class="dl-list" id="scorm-pathways"></ul>
    <h3 class="h4">Single modules</h3>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">SCORM packages for each module</caption>
      <thead><tr><th scope="col">Module</th><th scope="col">Version</th><th scope="col">Last changed</th><th scope="col"><span class="visually-hidden">Download</span></th></tr></thead>
      <tbody id="scorm-modules"></tbody>
    </table></div>
  </section>

  <section class="team-card" id="seats-card" aria-labelledby="seats-h">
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

// Reports: progress by module, by person and by pathway. reports.js fills it in from /api/team/report.
function reports() {
  return `<section class="page-head"><div class="wrap">
  <p class="eyebrow"><a href="team.html">Team</a></p>
  <h1 id="r-title">Reports</h1>
  <p class="lede" id="r-lede">Loading your team's progress…</p>
</div></section>
<section class="band" style="padding-top:1rem"><div class="wrap team" id="reports" aria-busy="true">
  <div class="notice" id="r-notice" role="status" hidden></div>
  <section class="team-card" aria-labelledby="r-range-h">
    <h2 class="h3" id="r-range-h">Choose what to show</h2>
    <form class="form inline-form" id="r-range" novalidate>
      <label for="r-from">Finished from <span class="opt">(optional)</span><input id="r-from" name="from" type="date"></label>
      <label for="r-to">Finished up to <span class="opt">(optional)</span><input id="r-to" name="to" type="date"></label>
      <button class="btn btn-secondary" type="submit">Show</button>
      <button class="btn btn-secondary" type="button" id="r-clear">Show all dates</button>
    </form>
    <p class="small-note" id="r-range-note" role="status">Showing all dates. Dates only change the "finished" figures: people who are part way through are always shown.</p>
    <p class="small-note">These reports cover learning on this website. If you use our SCORM packages, your LMS keeps those records.</p>
  </section>

  <section class="team-card" aria-labelledby="r-path-h">
    <div class="card-head"><h2 class="h3" id="r-path-h">By pathway</h2><button class="btn btn-secondary btn-sm" type="button" data-csv="path">Download (spreadsheet)</button></div>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">Progress by pathway</caption>
      <thead><tr><th scope="col">Pathway</th><th scope="col" class="num">Modules</th><th scope="col" class="num">People finished</th><th scope="col" class="num">Average progress</th></tr></thead>
      <tbody id="r-path"></tbody>
    </table></div>
  </section>

  <section class="team-card" aria-labelledby="r-mod-h">
    <div class="card-head"><h2 class="h3" id="r-mod-h">By module</h2><button class="btn btn-secondary btn-sm" type="button" data-csv="mod">Download (spreadsheet)</button></div>
    <p class="small-note">Modules with lots of people part way through, or a low average score, may be where people get stuck.</p>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">Progress by module</caption>
      <thead><tr><th scope="col">Module</th><th scope="col" class="num">Finished</th><th scope="col" class="num">Part way</th><th scope="col" class="num">Not started</th><th scope="col" class="num">Average quiz score</th></tr></thead>
      <tbody id="r-mod"></tbody>
    </table></div>
  </section>

  <section class="team-card" aria-labelledby="r-person-h">
    <div class="card-head"><h2 class="h3" id="r-person-h">By person</h2><button class="btn btn-secondary btn-sm" type="button" data-csv="person">Download everyone (spreadsheet)</button></div>
    <label for="r-who" class="pick-person">Choose a person<select id="r-who"></select></label>
    <p id="r-person-sum" role="status"></p>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">Module by module progress for the chosen person</caption>
      <thead><tr><th scope="col">Module</th><th scope="col">Status</th><th scope="col">Finished on</th><th scope="col" class="num">Quiz score</th></tr></thead>
      <tbody id="r-person"></tbody>
    </table></div>
  </section>
</div></section>`;
}

// The Owner page, for Groundwork itself. owner.js fills it in from /api/owner.
function owner() {
  const stat = function (id, label) {
    return `<li class="stat"><span class="stat-num" id="${id}">–</span><span class="stat-label">${label}</span></li>`;
  };
  return `<section class="page-head"><div class="wrap">
  <p class="eyebrow">Groundwork staff only</p>
  <h1>Owner</h1>
  <p class="lede" id="o-lede">Loading…</p>
</div></section>
<section class="band" style="padding-top:1rem"><div class="wrap team" id="owner" aria-busy="true">
  <div class="notice" id="o-notice" role="status" hidden></div>

  <section class="team-card" aria-labelledby="o-glance-h">
    <h2 class="h3" id="o-glance-h">At a glance</h2>
    <ul class="stats">
      ${stat('o-teams', 'Customers (teams)')}
      ${stat('o-seats', 'Web seats sold')}
      ${stat('o-scorm', 'Active SCORM licences')}
      ${stat('o-active', 'Active learners, last 30 days')}
    </ul>
  </section>

  <section class="team-card" aria-labelledby="o-renew-h">
    <h2 class="h3" id="o-renew-h">Renewals in the next 60 days</h2>
    <p id="o-renew-none" hidden>Nothing is due in the next 60 days.</p>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">Renewals due soon</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Customer</th><th scope="col">What</th><th scope="col">Admin</th></tr></thead>
      <tbody id="o-renew"></tbody>
    </table></div>
  </section>

  <section class="team-card" aria-labelledby="o-scorm-h">
    <h2 class="h3" id="o-scorm-h" tabindex="-1">Switch on a SCORM licence</h2>
    <ol class="steps steps-sm">
      <li>Agree the deal and invoice the customer.</li>
      <li>Choose their team below, or set up a new one with their admin's email address.</li>
      <li>Set the dates and staff limit, then select <strong>Save licence</strong>. Their admin sees SCORM downloads on their Team page straight away.</li>
    </ol>
    <form class="form" id="o-scorm-form" novalidate>
      <label for="o-team">Customer<select id="o-team" name="team"><option value="">A new customer (set up a team)</option></select></label>
      <div id="o-new" class="form">
        <label for="o-name">Organisation name<input id="o-name" name="teamName" type="text" maxlength="80" autocomplete="off"></label>
        <label for="o-email">Their admin's email address<input id="o-email" name="email" type="email" autocomplete="off"></label>
      </div>
      <div class="inline-form">
        <label for="o-start">Starts<input id="o-start" name="starts_on" type="date" required></label>
        <label for="o-end">Ends<input id="o-end" name="ends_on" type="date" required></label>
        <label for="o-staff">Staff covered<input id="o-staff" name="staff_limit" type="number" min="1" step="1" value="1000" inputmode="numeric"></label>
      </div>
      <label for="o-note">Note for yourself <span class="opt">(optional, for example the invoice number)</span><input id="o-note" name="note" type="text" maxlength="300" autocomplete="off"></label>
      ${messages('os')}
      <button class="btn btn-primary" type="submit">Save licence</button>
    </form>
  </section>

  <section class="team-card" aria-labelledby="o-notify-h">
    <h2 class="h3" id="o-notify-h">Send an update notice</h2>
    <p>When modules change, add an entry to the release notes, deploy, then send this. Every admin with an active SCORM licence gets an email listing what changed. Each release is sent only once.</p>
    <div class="preview" id="o-release"></div>
    ${messages('on')}
    <p class="btn-row"><button class="btn btn-primary" type="button" id="o-send">Send update notice</button></p>
  </section>

  <section class="team-card" aria-labelledby="o-list-h">
    <h2 class="h3" id="o-list-h">All customers</h2>
    <div class="table-scroll"><table class="data">
      <caption class="visually-hidden">Every customer team</caption>
      <thead><tr><th scope="col">Customer</th><th scope="col">Admin</th><th scope="col">Web plan</th><th scope="col">SCORM licence</th></tr></thead>
      <tbody id="o-list"></tbody>
    </table></div>
  </section>
</div></section>`;
}

// How to load the SCORM packages into an LMS. Public, so an LMS administrator can read it without an account.
function scormGuide() {
  return pageHead('For LMS administrators', 'Setting up our SCORM packages in your LMS', 'A short guide for whoever looks after your learning management system.') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow prose-block">
  <h2 class="h3">What you get</h2>
  <p>Each module is one SCORM 2004 (4th edition) package: a zip file with an <code>imsmanifest.xml</code> file at the top. A pathway file is a zip that holds one package per module. Unzip it first, then upload each module's package on its own.</p>
  <p>The packages work offline. They make no calls to outside websites, so they suit LMSs on closed networks.</p>
  <h2 class="h3">Uploading a module</h2>
  <ol class="steps">
    <li>In your LMS, add a new SCORM activity or course item.</li>
    <li>Upload the module's zip file without unzipping it, for example <code>Groundwork-F1-v1-SCORM2004.zip</code>.</li>
    <li>If asked for the SCORM version, choose <strong>SCORM 2004</strong>.</li>
    <li>Open it as a learner, work through two or three screens, close it and open it again. It should pick up where you left off.</li>
  </ol>
  <h2 class="h3">Settings to use</h2>
  <ul>
    <li><strong>Completion:</strong> let the package report completion. A module is complete when the learner reaches the end.</li>
    <li><strong>Pass mark:</strong> modules with a quiz report a score and pass or fail. The pass mark is built into each package, so leave your LMS's own mastery score blank or use the package's value.</li>
    <li><strong>Window:</strong> opening in a new window or the same window both work. The module adjusts to the screen, including phones.</li>
    <li><strong>Attempts:</strong> allow learners to come back to a module. Progress is saved as they go.</li>
  </ul>
  <h2 class="h3">When we update a module</h2>
  <p>Your organisation's admin gets an email listing what changed, and the module is marked <strong>Updated</strong> on their downloads page. Most LMSs let you replace a package's files and keep learner records. Check your LMS's help on "updating a SCORM package" before you replace one.</p>
  <h2 class="h3">Need help?</h2>
  <p><a href="contact.html">Contact us</a> with the name of your LMS and what you see, and we'll help you get set up.</p>
  <p class="no-print"><button class="btn btn-secondary" type="button" data-print>Print or save as PDF</button></p>
</div></section>`;
}

module.exports = { login, signup, reset, myLearning, play, team, reports, owner, scormGuide };
