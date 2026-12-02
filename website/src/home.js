'use strict';
// The Groundwork homepage. Pathway facts (module counts, minutes) come from the module files.
const { courseGrid, priceCards, moduleTotal, COURSES } = require('./catalogue');
const { PLANS } = require('../worker/plans.mjs');

const PATHWAYS = [
  { level: 'Foundations', slug: 'foundations', who: 'Everyone. First steps: what Claude is, clear prompts, checking its work and using it safely.' },
  { level: 'Practitioner', slug: 'practitioner', who: 'Regular users. Projects, research, data, documents and tools in day-to-day work.' },
  { level: 'Advanced', slug: 'advanced', who: 'Confident users. Multi-step tasks, agents, automation and a personal AI system.' },
  { level: 'Manager', slug: 'manager', who: 'Team leads. Redesigning team work, coaching and measuring the impact.' },
  { level: 'Leader', slug: 'leader', who: 'Senior leaders. Strategy, governance and risk, leading the change and return on investment.' }
];

// The hero's "I'm a..." picker: one suggested course for each kind of person.
const ROLES = [
  { id: 'team', label: 'Team member', course: 'ai-at-work-essentials' },
  { id: 'claude', label: 'Claude user', course: 'claude' },
  { id: 'lead', label: 'Manager or leader', course: 'leading-ai-at-work' },
  { id: 'owner', label: 'Business owner', course: 'ai-for-small-business' },
  { id: 'teach', label: 'Teacher or trainer', course: 'ai-for-educators' },
  { id: 'dev', label: 'Developer', course: 'building-with-claude' }
];

function roleSuggestions(claudeCount) {
  return ROLES.map(function (r) {
    const c = COURSES.find(function (x) { return x.slug === r.course; });
    const plan = PLANS[c.plan || c.slug];
    const count = c.slug === 'claude' ? claudeCount : c.modules.length;
    const href = c.slug === 'claude' ? 'courses.html#claude' : 'courses/' + c.slug + '.html';
    return { id: r.id, label: r.label, name: c.name, detail: count + ' modules · US$' + plan.price + ' per seat, per year', href };
  });
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function hours(min) {
  const h = Math.floor(min / 60);
  const m = Math.round((min % 60) / 5) * 5;
  if (!h) return m + ' min';
  return m ? h + ' h ' + m + ' min' : h + ' h';
}

function pathwayStats(modules) {
  return PATHWAYS.map(function (p, i) {
    const mods = modules.filter(function (m) { return m.level === p.level; });
    const minutes = mods.reduce(function (t, m) { return t + (m.minutes || 0); }, 0);
    return Object.assign({ step: i + 1, count: mods.length, minutes }, p);
  });
}

function home(modules) {
  const paths = pathwayStats(modules);
  const total = modules.length;
  const totalMin = modules.reduce(function (t, m) { return t + (m.minutes || 0); }, 0);
  const avg = Math.round(totalMin / total);

  const ladder = paths.map(function (p) {
    const bar = paths.map(function (_, j) { return '<span' + (j < p.step ? ' class="on"' : '') + '></span>'; }).join('');
    return '<li class="rung">' +
      '<div class="steps-bar" aria-hidden="true">' + bar + '</div>' +
      '<h3>' + esc(p.level) + '</h3>' +
      '<p class="who">' + esc(p.who) + '</p>' +
      '<p class="meta"><span><b>' + p.count + '</b> modules</span><span><b>' + hours(p.minutes) + '</b></span></p>' +
      '<a href="pathways/' + p.slug + '.html">See the ' + esc(p.level) + ' modules</a>' +
      '</li>';
  }).join('\n');

  const roles = roleSuggestions(total);
  const first = roles[0];
  const roleButtons = roles.map(function (r, i) {
    return '<button type="button" class="role" data-role="' + r.id + '" aria-pressed="' + (i === 0) + '">' + esc(r.label) + '</button>';
  }).join('');
  const allModules = moduleTotal(total);
  const courseCount = COURSES.filter(function (c) { return c.live; }).length;

  return `  <section class="hero">
    <div class="wrap">
      <div class="hero-panel">
        <div>
          <p class="eyebrow">Workplace training</p>
          <h1 style="margin-top:.9rem">Friendly training for real people at work</h1>
          <p class="lede">Short, practical courses for every role, starting with using AI well. Each module takes about ${avg} minutes and runs in any web browser. No jargon, and no LMS needed.</p>
          <div class="actions">
            <a class="btn btn-primary" href="try-f3.html">Try a module free</a>
            <a class="btn btn-secondary" href="pricing.html">See pricing</a>
          </div>
          <ul class="facts">
            <li>No sign-up for the free module</li>
            <li>Buy 1 seat or 1,000</li>
          </ul>
        </div>

        <div class="role-picker" data-roles='${esc(JSON.stringify(roles))}'>
          <h2 class="role-q" id="role-q">Find your course. I'm a…</h2>
          <div class="roles" role="group" aria-labelledby="role-q">${roleButtons}</div>
          <div class="role-pick" aria-live="polite">
            <div>
              <p class="role-label">We suggest</p>
              <p class="role-name" id="role-name">${esc(first.name)}</p>
              <p class="role-detail" id="role-detail">${esc(first.detail)}</p>
            </div>
            <a class="btn btn-warm" id="role-link" href="${first.href}">See the course</a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="facts-band" aria-label="Groundwork at a glance">
    <div class="wrap">
      <ul class="fact-strip">
        <li><b>${allModules}</b><span>modules across ${courseCount} courses</span></li>
        <li><b>~${avg} min</b><span>for a typical module</span></li>
        <li><b>No LMS</b><span>learn and manage your team on our site</span></li>
        <li><b>WCAG 2.2</b><span>AA accessible and keyboard friendly</span></li>
      </ul>
    </div>
  </section>

  <section class="band guessing-band" aria-labelledby="guess-h">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Why train your team</p>
        <h2 id="guess-h">Your team is already using AI. Without training, they're guessing.</h2>
      </div>
      <ul class="fact-strip guess-stats">
        <li><b>75%</b><span>of knowledge workers use AI at work</span></li>
        <li><b>78%</b><span>of those AI users bring their own AI tools</span></li>
        <li><b>39%</b><span>of AI users have had AI training from their employer</span></li>
      </ul>
      <p class="small-note stat-source">Source: <a href="https://blogs.microsoft.com/blog/2024/05/08/microsoft-and-linkedin-release-the-2024-work-trend-index-on-the-state-of-ai-at-work/">Microsoft and LinkedIn, 2024 Work Trend Index</a>, a survey of 31,000 people in 31 countries.</p>
      <ul class="guessing">
        <li><h3>Vague requests, patchy results</h3><p>People type a one-line request, get a bland answer and decide AI isn't much use.</p></li>
        <li><h3>Data in the wrong place</h3><p>Customer details and confidential files get pasted into whatever tool is handy.</p></li>
        <li><h3>Everyone making up their own rules</h3><p>With no shared approach, nobody is sure what's allowed or what good work looks like.</p></li>
      </ul>
      <p class="guessing-end">Groundwork gives everyone the same safe, practical basics in short modules, so the guessing stops. <a href="try-f3.html">Try a module free</a></p>
    </div>
  </section>

  <section class="band" aria-labelledby="courses-h">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Courses</p>
        <h2 id="courses-h">A course for every role</h2>
        <p>Whatever AI tool your people use, and whatever their role. The Workplace bundle includes every course except Building with Claude, and buying two or more courses together saves 10%. All prices are per seat (one person), per year.</p>
      </div>
${courseGrid('')}
      <p class="price-note">Teachers and trainers: see <a href="for-educators.html">AI for educators</a>. Running a small business? See <a href="for-small-business.html">AI for small business</a>.</p>
    </div>
  </section>

  <section class="band alt" aria-labelledby="paths-h">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Using Claude at work · five pathways</p>
        <h2 id="paths-h">A clear path from beginner to leader</h2>
        <p>Start everyone on Foundations, then add the pathways that fit each role. Examples are drawn from everyday work in any industry.</p>
      </div>
      <ol class="ladder">
${ladder}
      </ol>
    </div>
  </section>

  <section class="band" aria-labelledby="inside-h">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Inside every module</p>
        <h2 id="inside-h">Learn by doing, in under 20 minutes</h2>
        <p>Every module follows the same pattern, so learners know what to expect and finish what they start.</p>
      </div>
      <ol class="inside">
        <li><h3>Meet a real situation</h3><p>A short workplace story shows a common mistake and why it happens.</p></li>
        <li><h3>Build the skill</h3><p>Interactive steps show the better way, one idea at a time.</p></li>
        <li><h3>Try it on your own work</h3><p>Practise with a task from your week, guided by a checklist.</p></li>
        <li><h3>Check and keep</h3><p>A short quiz confirms the learning, and a one-page job aid card is kept for later.</p></li>
      </ol>
      <div class="inside-demo">
        <div class="section-head" style="margin:0">
          <h3 class="h3" style="margin:0">See the difference one module makes</h3>
          <p>In F3, Your first prompts, Sam learns to add a goal, some context and a format. Here is Sam's request before and after.</p>
          <p><a href="try-f3.html">Try F3 free, no sign-up</a></p>
        </div>
        <figure class="demo" aria-labelledby="demo-cap" style="margin:0">
          <figcaption id="demo-cap" class="demo-label">From module F3, Your first prompts</figcaption>
          <div>
            <p class="demo-label" style="margin-bottom:.5rem">Sam's first try</p>
            <p class="prompt weak">Write an email about the office move.</p>
          </div>
          <p class="arrow" aria-hidden="true">↓ three short additions</p>
          <div>
            <p class="demo-label" style="margin-bottom:.5rem">Sam's prompt after the module</p>
            <p class="prompt">
              <span class="line p1"><span class="tag">Goal</span>Tell staff about our office move, so they know what to do before moving day.</span>
              <span class="line p2"><span class="tag">Context</span>We move on Friday 12 March to 10 Harbour St. Pack desks by Thursday. Questions go to Jo in Facilities.</span>
              <span class="line p3"><span class="tag">Format</span>Under 150 words, friendly, a checklist of three actions.</span>
            </p>
          </div>
          <p class="demo-foot"><span>Result: an email ready to send</span><span>18 minutes</span></p>
        </figure>
      </div>
    </div>
  </section>

  <section class="band alt" aria-labelledby="teams-h">
    <div class="wrap teams">
      <div>
        <div class="section-head" style="margin-bottom:1.75rem">
          <p class="eyebrow">No LMS needed</p>
          <h2 id="teams-h">Train your team straight from our website</h2>
          <p>You don't need a learning management system (LMS). Your people take the courses in their web browser, and you manage your team here. It's ideal for small businesses, and it works just as well for large teams.</p>
        </div>
        <ol class="flow">
          <li><b>1</b><span><strong>Buy seats</strong>Mix and match the courses you need, or choose the Workplace bundle, then say how many learners. Pay by card.</span></li>
          <li><b>2</b><span><strong>Invite your people</strong>Add learners by email. Remove a leaver and the seat is free for someone new.</span></li>
          <li><b>3</b><span><strong>See progress</strong>Check who has started and finished, and download a report.</span></li>
        </ol>
        <p class="small-note">Already have an LMS? You can <a href="pricing.html#scorm">load the modules into it</a> instead.</p>
      </div>
      <div class="admin" role="img" aria-label="An example team admin page: 15 of 20 seats used, with three learners and their progress">
        <div class="admin-top"><h3>Team admin</h3><span class="seats">15 of 20 seats used</span></div>
        <div class="seatbar"><span></span></div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Learner</th><th>Pathway</th><th>Progress</th></tr></thead>
            <tbody>
              <tr><td>Aroha N.</td><td>Foundations</td><td><span class="pill done">Finished</span></td></tr>
              <tr><td>Daniel K.</td><td>Practitioner</td><td><span class="pill going">6 of 10</span></td></tr>
              <tr><td>Priya S.</td><td>Foundations</td><td><span class="pill new">Invited</span></td></tr>
            </tbody>
          </table>
        </div>
        <p class="example">Example data</p>
      </div>
    </div>
  </section>

  <section class="band" aria-labelledby="price-h">
    <div class="wrap">
      <div class="section-head">
        <p class="eyebrow">Pricing</p>
        <h2 id="price-h">Three ways to buy</h2>
        <p>Prices are in US dollars. Mix and match the courses your staff need, or get every everyday course in the Workplace bundle.</p>
      </div>
      ${priceCards('', total)}
      <p class="price-note">Teams of 500 or more learners can <a href="contact.html">ask for a quote</a>.</p>
    </div>
  </section>

  <section class="band" style="padding-top:0" aria-labelledby="cta-h">
    <div class="wrap">
      <div class="cta">
        <div><h2 id="cta-h">See it for yourself</h2><p>Take F3, Your first prompts, free in your browser. No sign-up needed.</p></div>
        <a class="btn btn-primary" href="try-f3.html">Try a module free</a>
      </div>
    </div>
  </section>
`;
}

module.exports = { home, pathwayStats, PATHWAYS, hours, ROLES };
