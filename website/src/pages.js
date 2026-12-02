'use strict';
// The public pages of the Groundwork website (apart from the homepage, in home.js).
// Words come from the approved "Groundwork website copy" doc. Module facts come from the module files.
const { esc, md } = require('./layout');
const { pathwayStats, hours } = require('./home');
const { COURSES, TOOLKIT, courseGrid, priceCards } = require('./catalogue');
const { PLANS, PLAN_ORDER, ONE_OFF, MULTI_DISCOUNT, FOUNDING, foundingOpen, VOLUME } = require('../worker/plans.mjs');
const volumeWords = VOLUME.slice().reverse().map(function (v) { return v.percent + '% off from ' + v.seats + ' learners'; }).join(' and ');
const schoolPlan = PLANS['educators-school'];
function longDate(d) { return new Date(d + 'T00:00:00Z').toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }

function usd(n) { return 'US$' + Number(n).toLocaleString('en-NZ'); }

const OUTCOMES = {
  Foundations: { heading: 'Foundations: a confident start with Claude', who: 'Everyone in your organisation, including people who have never used an AI tool.',
    learn: ['explain what Claude is good at, and where it falls short', 'write clear requests using a goal, context and format', 'check Claude\'s work before they rely on it', 'keep personal and confidential information safe', 'use Claude for everyday writing, files and images'] },
  Practitioner: { heading: 'Practitioner: make Claude part of your weekly work', who: 'People who use Claude regularly and want to get more done with less effort.',
    learn: ['structure longer prompts and set up Projects for ongoing work', 'research, analyse data and draft documents with Claude', 'write in their own voice and connect the tools they already use', 'save reusable prompts, and use Claude for meetings, planning and thinking problems through'] },
  Advanced: { heading: 'Advanced: hand Claude bigger pieces of work', who: 'Confident users who are ready for multi-step tasks and automation. No coding needed.',
    learn: ['delegate multi-step tasks and work safely with agents', 'automate routine work and build workflows a team can share', 'manage quality and risk when Claude does more of the work', 'build a prompt library and a personal AI system'] },
  Manager: { heading: 'Manager: lead a team that uses Claude', who: 'Team leads and supervisors.',
    learn: ['set clear expectations for how the team uses Claude', 'redesign team work so time saved goes to the right places', 'coach people and review AI-assisted work fairly', 'measure the impact on the team\'s results'] },
  Leader: { heading: 'Leader: set the direction for AI at work', who: 'Senior leaders and executives.',
    learn: ['shape an AI strategy that fits the organisation\'s goals', 'set governance, policy and risk controls', 'lead people through the change', 'judge the return on investment'] }
};

function pageHead(eyebrow, title, intro) {
  return `<section class="page-head"><div class="wrap">
  ${eyebrow ? '<p class="eyebrow">' + esc(eyebrow) + '</p>' : ''}
  <h1>${esc(title)}</h1>
  ${intro ? '<p class="lede">' + intro + '</p>' : ''}
</div></section>`;
}

function buyButton(level, pre) {
  return level === 'Foundations'
    ? `<a class="btn btn-primary" href="${pre}pricing.html?add=foundations#checkout">Buy Foundations: ${usd(PLANS.foundations.price)} per seat, per year</a>`
    : `<a class="btn btn-primary" href="${pre}pricing.html?add=claude#checkout">Get ${esc(level)} with Using Claude at work: ${usd(PLANS.claude.price)} per seat, per year</a>`;
}

// The "tell me when it's ready" form on coming-soon pages. site.js sends it to /api/interest.
function interestForm(name, id) {
  return `<form class="form interest-form" id="${id}" data-course="${esc(name)}" novalidate>
    <h2 class="h3" id="${id}-h">Tell me when it's ready</h2>
    <p>Leave your email and we'll let you know when ${esc(name)} opens. We won't use it for anything else.</p>
    <label for="${id}-email">Email<input id="${id}-email" name="email" type="email" autocomplete="email" required></label>
    <div class="hp" aria-hidden="true"><label for="${id}-web">Leave this empty<input id="${id}-web" name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="form-error" id="${id}-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Tell me when it's ready</button>
    <p class="form-ok" id="${id}-ok" role="status" hidden></p>
  </form>`;
}

// ---------- Live course pages (courses other than Claude) ----------
function coursePage(c, mods) {
  const minutes = mods.reduce(function (t, m) { return t + (m.minutes || 0); }, 0);
  const list = mods.map(function (m) {
    return `<li><a href="../modules/${m.id.toLowerCase()}.html"><span class="mid">${m.id}</span><span class="mtitle">${esc(m.title)}</span><span class="mmin">${m.minutes} min</span></a></li>`;
  }).join('');
  return pageHead(c.tool + ' · ' + mods.length + ' modules · ' + hours(minutes), c.name, esc(c.summary)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <p class="prose"><strong>Who it's for:</strong> ${esc(c.who)}</p>
    <p class="prose">${esc(c.why)}</p>
    <h2 class="h3" style="margin-top:1.5rem">By the end, learners can</h2>
    <ul class="ticks">${c.learn.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('')}</ul>
    ${c.needs ? '<p class="notice" style="margin-top:1.5rem"><strong>Before you start:</strong> ' + esc(c.needs) + '</p>' : ''}
    <p class="prose" style="margin-top:1.5rem">${PLANS.full.includes.includes(c.plan)
      ? 'Buy it on its own, or get it in the <a href="../pricing.html#full-suite">Workplace bundle</a> with every other course except Building with Claude.'
      : 'Sold separately. It isn\'t part of the Workplace bundle, but you get ' + MULTI_DISCOUNT.percent + '% off when you buy it with another course.'}</p>
    <div class="actions"><a class="btn btn-primary" href="../pricing.html?add=${c.plan}#checkout">Buy this course: ${usd(PLANS[c.plan].price)} per seat, per year</a>${c.plan === 'educators' ? '<a class="btn btn-secondary" href="../pricing.html#school">School licence: ' + usd(schoolPlan.price) + ' a year, up to ' + schoolPlan.staff + ' staff</a>' : PLANS.full.includes.includes(c.plan) ? '<a class="btn btn-secondary" href="../pricing.html#full-suite">See the Workplace bundle</a>' : ''}</div>
  </div>
  <div>
    <h2 class="h3">Modules in this course</h2>
    <ol class="mod-list">${list}</ol>
  </div>
</div></section>`;
}

// ---------- Coming-soon course pages ----------
function comingSoon(c) {
  const mods = c.modules.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('');
  const included = c.separate
    ? 'Sold on its own, separate from the Workplace bundle.'
    : 'Included in the <a href="../pricing.html#full-suite">Workplace bundle</a> at no extra cost once it opens.';
  return pageHead(c.tool + ' · Coming soon', c.name, esc(c.summary)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <p class="prose"><strong>Who it's for:</strong> ${esc(c.who)}</p>
    <p class="prose">${esc(c.why)}</p>
    <h2 class="h3">By the end, learners can</h2>
    <ul class="ticks">${c.learn.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('')}</ul>
    <h2 class="h3">Planned modules</h2>
    <ol class="plan-list">${mods}</ol>
    <p class="small-note">The module list may change as the course is built.</p>
  </div>
  <div class="note-card">
    ${interestForm(c.name, 'interest')}
    <p class="small-note">${included}</p>
  </div>
</div></section>`;
}

function toolkitPage() {
  return pageHead('For organisations · One-off purchase', TOOLKIT.name, esc(TOOLKIT.summary)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <p class="prose"><strong>Who it's for:</strong> ${esc(TOOLKIT.who)}</p>
    <h2 class="h3">What's in the kit</h2>
    <ul class="ticks"><li>A 30-day AI rollout plan to start from</li><li>An AI use policy template</li><li>A list of approved and not-approved uses</li><li>Questions to ask AI tool vendors</li><li>A team agreement template</li><li>A manager briefing script and staff briefing slides</li><li>Staff questions and answers</li></ul>
    <p class="prose">Every document comes as an editable Word or PowerPoint file and as a PDF, ready to add your organisation's name and rules. Each piece links to the matching course modules, so your people can learn the skills behind the rules.</p>
  </div>
  <div class="note-card">
    <h2 class="h3">${usd(ONE_OFF.toolkit.price)}, one-off</h2>
    <p>Download straight away after you pay, and again whenever you need it. Includes a year of updates.</p>
    <p class="form-error" id="toolkit-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="button" id="toolkit-buy">Buy the toolkit</button>
    <p class="small-note">You'll create an account (or log in), then pay securely by card. In this test version no real payment is taken.</p>
  </div>
</div></section>`;
}

// ---------- Landing pages for educators and small business ----------
const LANDINGS = {
  educators: {
    eyebrow: 'For educators', title: 'AI training for teachers, tutors and trainers',
    intro: 'Your learners are already using AI. Our short, practical courses help you use it well in your own work, and teach them to use it well too.',
    points: ['Written by a teacher and learning designer, with examples from schools, tertiary study and workplace training.', 'Short modules that fit around a teaching week, on any device.', 'Works with whichever AI tool your school or organisation uses.', 'Group pricing for schools and training providers on request.'],
    course: 'ai-for-educators', also: ['ai-at-work-essentials', 'claude']
  },
  'small-business': {
    eyebrow: 'For small business', title: 'AI training for small business owners',
    intro: 'You do every job yourself, so time saved is money. Learn to use AI for marketing, customer emails and admin, and to choose tools you can trust.',
    points: ['Practical examples from a café, a builder, an online shop and a consultant.', 'Works with any AI tool, including free ones.', 'Buy one seat for yourself, or a few for your team. No minimum order.', 'Simple rules and a one-page policy you can use with staff.'],
    course: 'ai-for-small-business', also: ['ai-at-work-essentials', 'claude']
  }
};

function landing(key) {
  const L = LANDINGS[key];
  const c = COURSES.find(function (x) { return x.slug === L.course; });
  return pageHead(L.eyebrow, L.title, esc(L.intro)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <h2 class="h3">Why Groundwork</h2>
    <ul class="ticks">${L.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('')}</ul>
  </div>
  <div class="note-card">
    <h2 class="h3">${esc(c.name)} <span class="tag-live">Available now</span></h2>
    <p>${esc(c.summary)}</p>
    <p>${usd(PLANS[c.plan].price)} per seat, per year, or included in the Workplace bundle.${c.plan === 'educators' ? ' Whole schools can buy a <a href="pricing.html#school">school licence</a>: ' + usd(schoolPlan.price) + ' a year for up to ' + schoolPlan.staff + ' staff.' : ''}</p>
    <div class="actions"><a class="btn btn-primary" href="courses/${c.slug}.html">See the course</a></div>
  </div>
</div></section>
<section class="band alt" aria-labelledby="also-h"><div class="wrap">
  <div class="section-head"><h2 id="also-h">Also useful</h2></div>
  ${courseGrid('', L.also)}
</div></section>`;
}

// ---------- Courses ----------
function courses(modules, all) {
  const paths = pathwayStats(modules);
  const map = paths.map(function (p) {
    const items = modules.filter(function (m) { return m.level === p.level; }).map(function (m) {
      return `<li><a href="modules/${m.id.toLowerCase()}.html"><span class="mid">${m.id}</span>${esc(m.title)}</a></li>`;
    }).join('');
    return `<section class="map-col" aria-labelledby="map-${p.slug}">
  <h2 id="map-${p.slug}"><a href="pathways/${p.slug}.html">${esc(p.level)}</a></h2>
  <p class="map-meta">${p.count} modules · ${hours(p.minutes)}</p>
  <ol>${items}</ol>
</section>`;
  }).join('\n');
  const rows = paths.map(function (p) {
    return `<tr><th scope="row"><a href="pathways/${p.slug}.html">${esc(p.level)}</a></th><td>${esc(OUTCOMES[p.level].who)}</td><td class="num">${p.count}</td><td class="num">${hours(p.minutes)}</td></tr>`;
  }).join('');
  return pageHead('Courses', 'Courses for everyone who uses AI at work',
    'Courses for every kind of AI user: our Claude course, courses that work with any AI tool, and a technical course for people who build with Claude. Buy one, or buy two or more and get ' + MULTI_DISCOUNT.percent + '% off.') + `
<section class="band" style="padding-top:1rem" aria-labelledby="all-h"><div class="wrap">
  <h2 id="all-h" class="visually-hidden">All courses</h2>
  ${courseGrid('')}
  <div class="toolkit-note">
    <h3>${esc(TOOLKIT.name)} <span class="tag-live">Available now</span></h3>
    <p>${esc(TOOLKIT.summary)}</p>
    <a href="courses/${TOOLKIT.slug}.html">Find out more<span class="visually-hidden"> about the ${esc(TOOLKIT.name)}</span></a>
  </div>
</div></section>
<section class="band alt" id="claude" aria-labelledby="claude-h"><div class="wrap">
  <div class="section-head">
    <p class="eyebrow">Available now</p>
    <h2 id="claude-h">Using Claude at work: ${modules.length} modules in five pathways</h2>
    <p>Each module takes 12 to 18 minutes and teaches one practical skill through a workplace story. Start everyone on Foundations, then add the pathways that fit each role.</p>
  </div>
  <div class="course-map">${map}</div>
  <div class="actions" style="margin-top:1.5rem"><a class="btn btn-primary" href="pricing.html?add=claude#checkout">Buy Using Claude at work: ${usd(PLANS.claude.price)} per seat, per year</a><a class="btn btn-secondary" href="pricing.html?add=foundations#checkout">Just Foundations: ${usd(PLANS.foundations.price)}</a></div>
</div></section>
<section class="band"><div class="wrap">
  <div class="section-head"><h2>Which Claude pathway fits?</h2></div>
  <div class="table-scroll"><table class="data">
    <thead><tr><th scope="col">Pathway</th><th scope="col">Who it's for</th><th scope="col" class="num">Modules</th><th scope="col" class="num">Time</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>
</div></section>
${COURSES.filter(function (c) { return c.live && c.level; }).map(function (c) {
    const mods = (all || []).filter(function (m) { return m.level === c.level; });
    const minutes = mods.reduce(function (t, m) { return t + (m.minutes || 0); }, 0);
    return `<section class="band alt" id="${c.slug}" aria-labelledby="${c.slug}-h"><div class="wrap">
  <div class="section-head">
    <p class="eyebrow">Available now · ${esc(c.tool)}</p>
    <h2 id="${c.slug}-h">${esc(c.name)}: ${mods.length} modules</h2>
    <p>${esc(c.summary)} About ${hours(minutes)} in all. ${PLANS.full.includes.includes(c.plan) ? 'Included in the Workplace bundle.' : 'Sold separately.'}</p>
  </div>
  <ol class="mod-list">${mods.map(function (m) { return `<li><a href="modules/${m.id.toLowerCase()}.html"><span class="mid">${m.id}</span><span class="mtitle">${esc(m.title)}</span><span class="mmin">${m.minutes} min</span></a></li>`; }).join('')}</ol>
  <p><a href="courses/${c.slug}.html">More about ${esc(c.name)}</a></p>
</div></section>`;
  }).join('\n')}
<section class="band"><div class="wrap"><div class="cta">
  <div><h2>Not sure where to start?</h2><p>Try F3, Your first prompts, free. No sign-up needed.</p></div>
  <a class="btn btn-primary" href="try-f3.html">Try a module free</a>
</div></div></section>`;
}

// ---------- Pathway pages ----------
function pathway(p, modules) {
  const o = OUTCOMES[p.level];
  const list = modules.filter(function (m) { return m.level === p.level; }).map(function (m) {
    return `<li><a href="../modules/${m.id.toLowerCase()}.html"><span class="mid">${m.id}</span><span class="mtitle">${esc(m.title)}</span><span class="mmin">${m.minutes} min</span></a></li>`;
  }).join('');
  return pageHead(p.level + ' pathway · ' + p.count + ' modules · ' + hours(p.minutes), o.heading, '<strong>Who it\'s for:</strong> ' + esc(o.who)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <h2 class="h3">By the end, learners can</h2>
    <ul class="ticks">${o.learn.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('')}</ul>
    <div class="actions">${buyButton(p.level, '../')}</div>
  </div>
  <div>
    <h2 class="h3">Modules in this pathway</h2>
    <ol class="mod-list">${list}</ol>
  </div>
</div></section>`;
}

// ---------- Module pages ----------
function modulePage(m, listing, next) {
  const free = m.id === 'F3';
  const btn = free
    ? '<a class="btn btn-primary" href="../try-f3.html">Try this module free</a>'
    : '<a class="btn btn-primary" href="../pricing.html?add=' + (m.level === 'Foundations' ? 'foundations' : 'claude') + '#checkout">Get this module</a>';
  const course = COURSES.find(function (c) { return c.level && c.level === m.level; });
  const partOf = course
    ? `Part of the <a href="../courses/${course.slug}.html">${esc(course.name)}</a> course.`
    : `Part of the <a href="../pathways/${m.level.toLowerCase()}.html">${esc(m.level)} pathway</a>.`;
  const nextLine = next
    ? `Next module: <a href="${next.id.toLowerCase()}.html">${next.id}, ${esc(next.title)}</a>.`
    : 'This is the last module in the ' + (course ? 'course.' : 'pathway.');
  return pageHead(m.level + ' · ' + m.id + ' · ' + m.minutes + ' minutes', m.title, esc(listing.summary)) + `
<section class="band" style="padding-top:1rem"><div class="wrap two-col">
  <div>
    <h2 class="h3">You'll learn to</h2>
    <ul class="ticks">${listing.learn.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('')}</ul>
    <div class="actions">${btn}</div>
  </div>
  <div class="note-card">
    <h2 class="h3">What's inside</h2>
    <p>A workplace story, interactive practice, a short quiz, and a one-page job aid card to keep.</p>
    <p>${partOf} ${nextLine}</p>
  </div>
</div></section>`;
}

// ---------- Try F3 ----------
function tryF3() {
  return pageHead('Free module', 'Try a module free: Your first prompts',
    'This is the full F3 module, exactly as your team would see it. It takes about 18 minutes, and you don\'t need to sign up. Your progress isn\'t saved, so you can\'t come back to where you left off.') + `
<section class="band" style="padding-top:0"><div class="wrap">
  <div class="player-frame">
    <iframe src="try/f3/index.html" title="F3, Your first prompts (interactive module)" loading="lazy"></iframe>
  </div>
  <div class="player-bar">
    <p><strong>What you'll practise:</strong> turning a vague request into a clear one, using a goal, context and format.</p>
    <a class="btn btn-secondary" href="try/f3/index.html" target="_blank" rel="noopener">Open full screen</a>
  </div>
  <p class="small-note">Works in any up-to-date browser on a computer, tablet or phone. Keyboard and screen reader friendly.</p>
</div></section>
<section class="band" style="padding-top:0"><div class="wrap"><div class="cta">
  <div><h2>Liked it?</h2><p>F3 is one of 34 modules in our Claude course.</p></div>
  <div class="actions" style="margin:0"><a class="btn btn-secondary" href="courses.html">See all courses</a><a class="btn btn-primary" href="pricing.html">See pricing</a></div>
</div></div></section>`;
}

// ---------- Pricing ----------
function pricing(modules, all) {
  const count = function (level) { return (all || []).filter(function (m) { return m.level === level; }).length; };
  const inFull = COURSES.filter(function (c) { return c.live && c.level && PLANS.full.includes.includes(c.plan); });
  const total = (all || modules).length - count('Building with Claude');
  const faq = [
    ['Can I buy more than one course?', 'Yes. Tick every course you want, choose the number of learners, and pay once. If you buy two or more courses, you get ' + MULTI_DISCOUNT.percent + '% off all of them, every year you renew. The Workplace bundle counts as one course.'],
    ['Do I need a learning management system (LMS)?', 'No. Your people take the courses in their web browser, and you invite learners, manage seats and download progress reports from your team admin page. If your organisation already has an LMS, you can buy a SCORM licence and load the modules into it instead.'],
    ['Why pay when there are free AI courses?', 'Free courses, including those from AI companies, are a good start for individuals. Groundwork is built for organisations: you set up your whole team in minutes, see who has finished, download progress reports and give everyone a certificate. Our modules practise real workplace situations, and most of our courses work with any AI tool, so one programme covers your whole team.'],
    ['Is there a price for whole schools?', 'Yes. A school licence for AI for Educators costs ' + usd(schoolPlan.price) + ' a year and covers up to ' + schoolPlan.staff + ' staff. For larger schools or groups of schools, please contact us.'],
    ['Do larger teams get a discount?', 'Yes. You get ' + volumeWords + '. This adds to the ' + MULTI_DISCOUNT.percent + '% multi-course discount, applies every year you renew, and goes up automatically if you add seats later. For 500 or more learners, ask us for a quote.'],
    ['Can I buy for just myself?', 'Yes. Buy one seat and you\'re both the buyer and the learner.'],
    ['Can I add more learners later?', 'Yes. Buy extra seats from your team admin page at any time. They renew on the same date as your other seats.'],
    ['What happens when someone leaves?', 'Remove them from your team and the seat is free for someone else.'],
    ['What happens at renewal?', 'We email you 30 days before. If you don\'t renew, access ends on the renewal date.'],
    ['Do you offer refunds?', 'No. Try F3 free first to make sure the modules suit your team.'],
    ['How do I pay?', 'By card, through our secure payment provider. We never see or store your card details. You\'ll get a receipt by email.']
  ].map(function (q) { return '<details><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>'; }).join('');
  const boxes = PLAN_ORDER.map(function (k) {
    const pl = PLANS[k];
    const c = COURSES.find(function (x) { return x.plan === k; });
    const inside = PLAN_ORDER.filter(function (o) { return (PLANS[o].includes || []).includes(k); });
    const what = k === 'full' ? 'All ' + modules.length + ' Claude modules and every course for any AI tool. Not Building with Claude.'
      : k === 'claude' ? 'All ' + modules.length + ' modules in five pathways. Included in the Workplace bundle.'
      : k === 'foundations' ? 'The 8 Claude Foundations modules.'
      : count(c.level) + ' modules. ' + (PLANS.full.includes.includes(k) ? 'Included in the Workplace bundle.' : 'Not in the Workplace bundle.');
    return `<li><label class="plan-pick" for="pick-${k}">
        <input type="checkbox" id="pick-${k}" name="plan" value="${k}" data-price="${pl.price}"${k === 'full' ? ' checked' : ''}${inside.length ? ' data-in="' + inside.join(' ') + '"' : ''}>
        <span class="plan-name">${esc(pl.name)}</span>
        <span class="plan-price">${usd(pl.price)}</span>
        <span class="plan-what">${esc(what)}</span>
        <span class="plan-note" data-note hidden>Already included in a course you've ticked.</span>
      </label></li>`;
  }).join('');
  const row = function (name, who, mods, price, full, key, href) {
    return '<tr><th scope="row">' + esc(name) + (who ? '<span class="compare-who">' + esc(who) + '</span>' : '') + '</th><td data-label="Modules">' + mods + '</td><td data-label="Price">' + price + '</td><td data-label="In the bundle">' + full
      + '</td><td class="compare-add"><a href="' + (href || 'pricing.html?add=' + key + '#checkout') + '">' + (href ? 'See' : 'Add') + '<span class="visually-hidden"> ' + esc(name) + '</span></a></td></tr>';
  };
  const claude = COURSES.find(function (c) { return c.slug === 'claude'; });
  const rows = row(PLANS.full.name, 'Every course for everyday work with AI: all the courses marked Yes below.', total, usd(PLANS.full.price), '', 'full')
    + row('Using Claude at work: all five pathways', claude.who, modules.length, usd(PLANS.claude.price), 'Yes', 'claude')
    + row(PLANS.foundations.name, 'The first Claude pathway, for everyone starting out. Part of Using Claude at work.', count('Foundations') || 8, usd(PLANS.foundations.price), 'Yes', 'foundations')
    + COURSES.filter(function (c) { return c.live && c.plan; }).map(function (c) {
      const inF = PLANS.full.includes.includes(c.plan);
      return row(c.name, c.who, count(c.level), usd(PLANS[c.plan].price), inF ? 'Yes' : 'No, sold separately', c.plan)
        + (c.plan === 'educators' ? row(schoolPlan.name, 'A whole school, up to ' + schoolPlan.staff + ' staff.', count(c.level), usd(schoolPlan.price) + ' per school', 'No', '', '#school') : '');
    }).join('');
  return pageHead('Pricing', 'Simple pricing, per seat, per year',
    'Prices are in US dollars. Buy 1 seat or 499 with no minimum order. Seats renew each year. Buy two or more courses together and get ' + MULTI_DISCOUNT.percent + '% off, and save more with 100 or more learners. Everything runs in your web browser, so you don\'t need a learning management system (LMS).') + `
<section class="band" style="padding-top:1rem"><div class="wrap">
  ${foundingOpen() ? '<p class="notice founding" id="founding">Founding-customer offer: ' + FOUNDING.percent + '% off your first year, for our first ' + FOUNDING.customers + ' customers. Ends ' + longDate(FOUNDING.until) + '. In return, we\'d love a short quote about how it went, with your name and organisation, if you\'re happy to share one.</p>' : ''}
  ${priceCards('', modules.length, 'h2')}

  <div class="course-compare" id="courses">
    <h2 class="h3">Mix and match your courses</h2>
    <p>Choose the courses each team needs. Every price is per seat, per year, and buying two or more saves ${MULTI_DISCOUNT.percent}%.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Course prices">
    <table class="data compare">
      <thead><tr><th scope="col">Course</th><th scope="col">Modules</th><th scope="col">Price</th><th scope="col">In the bundle</th><th scope="col"><span class="visually-hidden">Buy</span></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    </div>
  </div>

  <form class="checkout" id="checkout" aria-labelledby="checkout-h" data-discount="${MULTI_DISCOUNT.percent}" data-min="${MULTI_DISCOUNT.minCourses}" data-founding="${foundingOpen() ? FOUNDING.percent : 0}" data-volume='${JSON.stringify(VOLUME)}' data-kit="${ONE_OFF.toolkit.freeWithBundleSeats}" novalidate>
    <h2 id="checkout-h" class="h3">Buy seats</h2>
    <fieldset class="plan-picks">
      <legend>Choose your courses <span class="opt">(prices per seat, per year)</span></legend>
      <ul>${boxes}</ul>
    </fieldset>
    <div class="fields">
      <label for="seats">How many learners?
        <input id="seats" name="seats" type="number" min="1" max="499" value="10" inputmode="numeric">
      </label>
      <div class="total" aria-live="polite">
        <p id="discount-line" hidden><span id="discount-label">Multi-course discount (${MULTI_DISCOUNT.percent}%)</span>: <strong id="discount">US$0</strong></p>
        <p><span id="total-label">Total per year</span>: <strong id="total">${usd(PLANS.full.price * 10)}</strong></p>
      </div>
    </div>
    <p class="small-note" id="renew-note" hidden>From your second year, your usual discount of <span id="renew-pct">${MULTI_DISCOUNT.percent}%</span> applies instead.</p>
    <p class="notice" id="kit-bonus" hidden>With ${ONE_OFF.toolkit.freeWithBundleSeats} or more Workplace bundle seats, the ${esc(TOOLKIT.name)} (${usd(ONE_OFF.toolkit.price)}) is included free. You'll find it on your My learning page.</p>
    <p class="small-note">Everyone on your team gets every course you buy, so choose the number of people who need them. Larger teams save more: ${volumeWords}, on top of the multi-course discount.</p>
    <p class="form-error" id="checkout-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Continue to payment</button>
    <p class="small-note" id="checkout-note">You'll create an account (or log in), then pay securely by card. In this test version no real payment is taken.</p>
    <p class="small-note">Buying for 500 or more learners? <a href="contact.html">Ask for a quote</a>.</p>
  </form>
</div></section>
<section class="band" style="padding-top:0" aria-labelledby="kit-h"><div class="wrap">
  <div class="toolkit-note" id="toolkit">
    <h2 class="h3" id="kit-h">${esc(TOOLKIT.name)}: ${usd(ONE_OFF.toolkit.price)} one-off</h2>
    <p>${esc(TOOLKIT.summary)} Includes a year of updates. Not part of the multi-course discount.</p>
    <a href="courses/${TOOLKIT.slug}.html">See what's in the toolkit</a>. Included free with ${ONE_OFF.toolkit.freeWithBundleSeats} or more Workplace bundle seats.
  </div>
  <div class="toolkit-note" id="school" style="margin-top:1rem">
    <h2 class="h3">${esc(schoolPlan.name)}: ${usd(schoolPlan.price)} a year</h2>
    <p>Every module of AI for Educators for up to ${schoolPlan.staff} staff at one school, with the same team page, progress reports and certificates. For larger schools or groups of schools, <a href="contact.html">contact us</a>.</p>
    <p class="form-error" id="school-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="button" id="school-buy">Buy a school licence</button>
  </div>
  <div class="toolkit-note" id="multi-site" style="margin-top:1rem">
    <h2 class="h3">Several locations, franchises and groups</h2>
    <p>Running more than one site? Buy seats for every location in one order, so all your staff count towards the volume discount: ${volumeWords}. You manage everyone from one team page.</p>
    <p>Franchise groups, business associations and other networks that want to offer Groundwork to their members can <a href="contact.html">talk to us</a>.</p>
  </div>
</div></section>
<section class="band alt"><div class="wrap narrow">
  <div class="section-head"><h2>Questions and answers</h2></div>
  <div class="faq">${faq}</div>
</div></section>`;
}

// ---------- How it works ----------
function howItWorks() {
  return pageHead('How it works', 'How Groundwork works', '') + `
<section class="band" style="padding-top:1rem"><div class="wrap how">
  <section aria-labelledby="h-ind">
    <h2 id="h-ind" class="h3">For individuals</h2>
    <ol class="flow">
      <li><b>1</b><span>Buy a seat and create your account.</span></li>
      <li><b>2</b><span>Start with any module in your plan. Your progress is saved as you go.</span></li>
      <li><b>3</b><span>Finish a pathway to earn a certificate.</span></li>
    </ol>
  </section>
  <section aria-labelledby="h-team">
    <h2 id="h-team" class="h3">For teams</h2>
    <ol class="flow">
      <li><b>1</b><span><strong>Buy seats</strong>Choose a plan and how many learners.</span></li>
      <li><b>2</b><span><strong>Invite your people</strong>Add learners by email. Each person gets an invitation to set up their account.</span></li>
      <li><b>3</b><span><strong>See progress</strong>Your team admin page shows who has started and finished. Download a report at any time.</span></li>
      <li><b>4</b><span><strong>Change as you go</strong>Remove leavers, add new starters and buy more seats when you need them.</span></li>
    </ol>
  </section>
</div></section>
<section class="band alt"><div class="wrap two-col">
  <div>
    <h2 class="h3">For organisations with their own LMS</h2>
    <p class="prose">The SCORM licence gives you every module in the Workplace bundle as SCORM 2004 files to upload to your learning management system. Your LMS tracks completion and quiz scores.</p>
    <p class="prose">When we update a module, you can download the new version from your admin page, with a note on what changed. We release bigger updates about twice a year and tell you in advance.</p>
    <div class="actions"><a class="btn btn-secondary" href="contact.html">Ask about SCORM</a></div>
  </div>
  <div>
    <h2 class="h3">Built for everyone</h2>
    <ul class="ticks">
      <li>Meets WCAG 2.2 AA accessibility, with full keyboard access and screen reader support.</li>
      <li>Works on computers, tablets and phones.</li>
      <li>Modules make no calls to outside websites, so they work behind company firewalls.</li>
      <li>Written in plain English with examples from everyday work in any industry.</li>
    </ul>
  </div>
</div></section>`;
}

// ---------- About ----------
function about() {
  const live = COURSES.filter(function (c) { return c.live; });
  const list = live.map(function (c) {
    const href = c.slug === 'claude' ? 'courses.html#claude' : 'courses/' + c.slug + '.html';
    return '<li><strong><a href="' + href + '">' + esc(c.name) + '</a>:</strong> ' + esc(c.who) + '</li>';
  }).join('');
  return pageHead('About', 'About Groundwork', '') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow prose-block">
  <p>Groundwork makes short, practical training that helps people at work use AI well. We offer ${live.length} courses: one built around Claude, five that work with any AI tool, and one for technical teams who build with Claude. Our modules are designed by an experienced learning designer. Each one is built around a real workplace situation, with practice on the learner's own tasks and a job aid to keep.</p>
  <p>We believe everyone at work, not just technical teams, should be able to use AI with confidence and good judgement. So we start with the basics, keep modules short, and write in plain English.</p>
  <h2 class="h3">Our courses</h2>
  <ul class="ticks">${list}</ul>
  <p>Organisations can mix and match the courses each team needs, or choose the <a href="pricing.html">Workplace bundle</a>. There's also the <a href="courses/ai-rollout-toolkit.html">AI Rollout Toolkit</a>, a ready-made kit for introducing AI at work.</p>
  <h2 class="h3">No LMS needed</h2>
  <p>Your people take the courses in their web browser, and you manage your team on our website: invite learners, free up seats when someone leaves, and download progress reports. This makes it easy for small businesses to get started. Organisations that already have a learning management system (LMS) can use our SCORM licence instead.</p>
  <h2 class="h3">Our approach</h2>
  <ul class="ticks">
    <li><strong>Outcome first:</strong> every module teaches one skill learners can use the same day.</li>
    <li><strong>Learn by doing:</strong> stories, practice and feedback, not slides.</li>
    <li><strong>Safe by design:</strong> checking AI output and protecting information are built into every course.</li>
    <li><strong>Kept up to date:</strong> AI changes quickly, so we review and update our courses regularly.</li>
    <li><strong>Accessible to all:</strong> WCAG 2.2 AA, plain language and mobile friendly.</li>
  </ul>
  <h2 class="h3">Independence</h2>
  <p>Groundwork is an independent training provider. We are not affiliated with, or endorsed by, Anthropic, or any other AI company. Claude is a trademark of Anthropic.</p>
</div></section>`;
}

// ---------- Contact ----------
function contact() {
  return pageHead('Contact', 'Get in touch',
    'Questions about the modules, a quote for 500 or more learners, or the SCORM licence? Send us a message and we\'ll get back to you.') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow">
  <form class="form" id="contact-form" novalidate>
    <label for="c-name">Name<input id="c-name" name="name" autocomplete="name" required></label>
    <label for="c-email">Work email<input id="c-email" name="email" type="email" autocomplete="email" required></label>
    <label for="c-org">Organisation <span class="opt">(optional)</span><input id="c-org" name="organisation" autocomplete="organization"></label>
    <label for="c-topic">What's it about?
      <select id="c-topic" name="topic"><option>General question</option><option>Quote for 500+ learners</option><option>SCORM licence</option><option>Help with my account</option></select>
    </label>
    <label for="c-count">Number of learners <span class="opt">(optional)</span><input id="c-count" name="learners" type="number" min="1" inputmode="numeric"></label>
    <label for="c-msg">Message<textarea id="c-msg" name="message" rows="5" required></textarea></label>
    <div class="hp" aria-hidden="true"><label for="c-web">Leave this empty<input id="c-web" name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="form-error" id="c-error" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Send message</button>
  </form>
  <div class="sent" id="c-sent" role="status" hidden>
    <h2 class="h3">Thanks, your message is on its way.</h2>
    <p>We've emailed a copy to <strong id="c-sent-email"></strong> so you know we've got it.</p>
  </div>
</div></section>`;
}

// ---------- Page not found ----------
function notFound() {
  return pageHead('', 'We couldn\'t find that page', 'It may have moved. Try the <a href="/">homepage</a> or <a href="/courses.html">all courses</a>.');
}

// ---------- Legal placeholders ----------
function legal(title) {
  return pageHead('', title, '') + `
<section class="band" style="padding-top:1rem"><div class="wrap narrow prose-block">
  <p>This page will be written before the site goes live. If you have a question in the meantime, please <a href="contact.html">get in touch</a>.</p>
</div></section>`;
}

module.exports = { coursePage, comingSoon, toolkitPage, landing, courses, pathway, modulePage, tryF3, pricing, howItWorks, about, contact, legal, notFound, pageHead, OUTCOMES };
