'use strict';
// Every Groundwork course, live or coming soon. The Claude course's modules come from the module files;
// the others list their planned modules until they are built. A live course other than Claude has a
// level (the level in its module files), and its modules then come from the module files too. Words follow "New courses beyond Claude"
// (approved by Cam, 30 November 2026). Coming-soon courses show no price. Never claim a course makes an
// organisation "compliant" with any law.

const { esc } = require('./layout');
const { PLANS, MULTI_DISCOUNT, ONE_OFF } = require('../worker/plans.mjs');

const COURSES = [
  {
    slug: 'claude', name: 'Using Claude at work', live: true, tool: 'Claude',
    outcome: 'Get real work done with Claude, from a first clear prompt to a team-wide plan.',
    who: 'Organisations and people who use Claude, from first prompt to leading the change.',
    summary: 'Five pathways, from Foundations to Leader, all built around Claude.'
  },
  {
    slug: 'ai-at-work-essentials', name: 'AI at Work Essentials', tool: 'Any AI tool', live: true, level: 'AI at Work Essentials', plan: 'essentials',
    outcome: 'Turn a vague request into a useful first draft, and check it before it goes anywhere.',
    who: 'Every worker, whatever AI tool they use or have been given.',
    summary: 'The everyday skills to use any AI tool well: clear prompts, checking the output and keeping data safe.',
    why: 'One course for a mixed workplace, where some people use Copilot, some use ChatGPT and some use Gemini.',
    learn: ['explain what generative AI is good at, and where it falls short', 'write clear requests using a goal, context and format', 'check AI output for errors, made-up facts and bias', 'keep personal and confidential information out of AI tools', 'use AI openly and within their organisation\'s rules'],
    modules: ['What generative AI is, and what it is not', 'Picking the right tool for the job', 'Your first prompts: goal, context, format', 'Getting better answers: follow-ups and examples', 'Checking AI output: errors, made-up facts and bias', 'Keeping data safe: what never goes into an AI tool', 'AI for everyday tasks: email, notes, summaries and planning', 'Using AI openly: disclosure, honesty and your organisation\'s rules', 'AI images: making them and using them responsibly', 'AI meeting tools: notes, recordings and consent']
  },
  {
    slug: 'safe-ai-use', name: 'Safe AI Use', tool: 'Any AI tool', live: true, level: 'Safe AI Use', plan: 'safe',
    outcome: 'Know what never goes into an AI tool, with a certificate that shows the training is done.',
    who: 'All staff, every year, in organisations that want a record that people were trained.',
    summary: 'A short yearly refresher on using AI safely, with a scored check and a certificate.',
    why: 'Unapproved AI tools are now a common data risk. This fits beside the privacy and security training you already run each year.',
    learn: ['explain why unapproved AI tools are a risk', 'keep personal and confidential information safe', 'spot wrong or biased output before it causes harm', 'know their own responsibilities when they use AI'],
    modules: ['Shadow AI: why unapproved tools are a risk', 'Data, privacy and confidential information', 'Spotting wrong or biased output before it causes harm', 'Your responsibilities, with a short scored check and certificate']
  },
  {
    slug: 'leading-ai-at-work', name: 'Leading AI at Work', tool: 'Any AI tool', live: true, level: 'Leading AI at Work', plan: 'leading',
    outcome: 'Leave with simple team rules for AI and a draft policy you can put to use straight away.',
    who: 'Team leaders, managers and senior leaders.',
    summary: 'A practical plan for leading a team or organisation that uses AI, without a vendor pitch.',
    why: 'Leaders are asked to "do something about AI". This gives them a plan they can start on straight away.',
    learn: ['see where AI helps their team, and where it doesn\'t', 'set simple team rules for AI use', 'ask the right questions when choosing tools', 'lead people through the change and measure whether it is working', 'write an AI use policy from a template'],
    modules: ['Where AI helps your team, and where it doesn\'t', 'Setting simple team rules for AI use', 'Choosing tools: questions to ask any vendor', 'Leading the change: worries, skills and workload', 'Measuring whether AI is actually helping', 'Writing an AI use policy (with a fill-in template)']
  },
  {
    slug: 'ai-for-small-business', name: 'AI for Small Business Owners', tool: 'Any AI tool', live: true, level: 'AI for Small Business Owners', plan: 'small-business',
    outcome: 'Hand off the marketing posts, customer emails and admin that eat into your evenings.',
    who: 'Owners, sole traders and small teams with no IT or HR department.',
    summary: 'Save time on marketing, customer emails and admin, and choose tools you can trust.',
    why: 'When you do every job yourself, time saved is money. Every example comes from a real small business: a café, a builder, an online shop and a consultant.',
    learn: ['find the tasks where AI saves them time this week', 'write marketing and social posts that still sound like them', 'handle customer emails, quotes and complaints faster', 'cut admin time on invoices, rosters and planning', 'choose AI tools wisely and set simple rules for staff'],
    modules: ['Where AI can save you time this week', 'Marketing and social posts without sounding like a robot', 'Customer emails, quotes and complaints', 'Admin: invoices, rosters, notes and planning', 'Choosing and paying for tools: free versus paid, privacy and terms', 'Simple rules for you and your staff (with a one-page policy)']
  },
  {
    slug: 'ai-for-educators', name: 'AI for Educators', tool: 'Any AI tool', live: true, level: 'AI for Educators', plan: 'educators',
    outcome: 'Plan lessons with AI, and set assessment that still shows what learners really know.',
    who: 'Teachers, tertiary tutors and workplace trainers.',
    summary: 'Use AI well in teaching, and help learners use it well too.',
    why: 'Schools and training providers are already using AI. Written by a teacher and learning designer, with examples from real classrooms and courses.',
    learn: ['weigh the risks and opportunities of AI in education', 'plan lessons and resources with AI', 'decide what AI should and shouldn\'t do in feedback and marking', 'design assessment with AI in mind', 'use AI for accessibility and to teach learners to use it well'],
    modules: ['AI in education: risks and opportunities', 'Planning lessons and resources with AI', 'Feedback and marking: what AI should and shouldn\'t do', 'Academic integrity and AI-aware assessment design', 'Accessibility and differentiation with AI', 'Teaching students to use AI well']
  },
  {
    slug: 'building-with-claude', name: 'Building with Claude', tool: 'Claude (technical)', separate: true, live: true, level: 'Building with Claude', plan: 'building',
    outcome: 'Ship a working Claude tool with permissions, review and cost controls in place.',
    needs: 'Learners need basic coding skills, and should be comfortable using a terminal and Git.',
    who: 'Developers, IT staff and technical power users who build tools or automate work with Claude.',
    summary: 'Use Claude Code and the Claude API safely and well, from first task to shipping.',
    why: 'Teams adopting Claude Code or the API need people who review changes, protect data and control cost.',
    learn: ['understand tokens, context, model choice and cost', 'work safely with Claude Code, with permissions, review and version control', 'call the API and connect Claude to their systems', 'build, test and guard multi-step agents', 'ship responsibly, with security, monitoring and cost in mind'],
    modules: ['How models work, for builders: tokens, context, model choice and cost', 'Getting started with Claude Code: set-up and first tasks', 'Working safely with Claude Code: permissions, reviewing changes and version control', 'Teaching Claude your project: instruction files and skills', 'Your first API call: choosing a model and prompting from code', 'Connecting Claude to your systems: tools and MCP connectors', 'Building agents: multi-step workflows, testing and guardrails', 'Shipping responsibly: security, data, monitoring and cost']
  }
];

const TOOLKIT = {
  slug: 'ai-rollout-toolkit', name: 'AI Rollout Toolkit',
  who: 'Owners and managers at small and mid-size organisations with no AI policy yet.',
  summary: 'A ready-made kit for introducing AI at work: a policy template, a list of approved and unapproved uses, a manager briefing script, a staff FAQ and a 30-day rollout checklist.'
};

function bySlug(slug) { return COURSES.find(function (c) { return c.slug === slug; }); }

// ---------- Course cards ----------
// One card per course. Live courses link to their modules; coming-soon courses to their own page.
// Each course has its own soft tile colour (tile-1 to tile-7 in the website theme). Live courses show
// their price per seat; coming-soon courses show no price. The outcome line leads with the result for the
// learner (sell results, not features); keep it free of numbers we can't back up.
function courseCard(c, pre) {
  const href = c.slug === 'claude' ? pre + 'courses.html#claude' : pre + 'courses/' + c.slug + '.html';
  const status = c.live ? '<span class="tag-live">Available now</span>' : '<span class="tag-soon">Coming soon</span>';
  const plan = PLANS[c.plan || c.slug];
  const price = c.live && plan ? `<p class="course-price"><b>US$${plan.price}</b> per seat, per year</p>` : '';
  return `<li class="course-card tile-${COURSES.indexOf(c) % 7 + 1}${c.live ? ' live' : ''}">
    <p class="course-tool">${esc(c.tool)}</p>
    <h3><a href="${href}">${esc(c.name)}</a></h3>
    ${c.outcome ? `<p class="course-outcome">${esc(c.outcome)}</p>` : ''}
    <p>${esc(c.summary)}</p>
    <p class="course-who"><strong>For:</strong> ${esc(c.who)}</p>
    ${price}
    <p class="course-status">${status}${c.separate ? ' <span class="course-sep">Sold separately</span>' : ''}</p>
  </li>`;
}

// How many modules there are across every course: Claude's come from the module files, the others from their lists.
function moduleTotal(claudeCount) {
  return COURSES.reduce(function (t, c) { return t + (c.slug === 'claude' ? claudeCount : (c.modules || []).length); }, 0);
}

function courseGrid(pre, only) {
  const list = only ? COURSES.filter(function (c) { return only.includes(c.slug); }) : COURSES;
  return '<ul class="course-grid">' + list.map(function (c) { return courseCard(c, pre); }).join('') + '</ul>';
}

// ---------- Price cards ----------
// The three ways to buy, shown on the homepage and the pricing page. Prices come from plans.mjs.
function priceCards(pre, claudeCount, h) {
  h = h || 'h3';
  const money = function (n) { return '$' + Number(n).toLocaleString('en-NZ'); };
  const yearly = Object.keys(PLANS).filter(function (k) { return k !== 'full'; });
  const from = Math.min.apply(null, yearly.map(function (k) { return PLANS[k].price; }));
  const inFull = PLANS.full.includes.filter(function (k) { return k !== 'foundations' && k !== 'claude'; })
    .map(function (k) { return '<li>' + esc(PLANS[k].name) + '</li>'; }).join('');
  return `<div class="prices">
        <div class="price">
          <${h}>Mix and match</${h}>
          <p class="amount"><span class="from">from</span> ${money(from)}<small>per seat, per year, per course</small></p>
          <p class="price-lede">Choose the courses each team needs.</p>
          <ul><li>Learn in the browser: no LMS needed</li><li>Buy any course on its own</li><li>Buy two or more and save ${MULTI_DISCOUNT.percent}% every year</li><li>100 or more learners: save up to a further 25%</li><li>Includes Building with Claude, for technical teams</li></ul>
          <a class="btn btn-secondary" href="${pre}pricing.html#courses">Compare the courses</a>
        </div>
        <div class="price featured" id="full-suite">
          <p class="price-badge">Best value</p>
          <${h}>Workplace bundle</${h}>
          <p class="amount">${money(PLANS.full.price)}<small>per seat, per year</small></p>
          <p class="price-lede">Every course for everyday work with AI, for everyone in your organisation.</p>
          <ul><li>Using Claude at work (${claudeCount} modules)</li>${inFull}<li>Learn in the browser, with team management, progress reports and certificates</li><li>${ONE_OFF.toolkit.freeWithBundleSeats} or more seats: the AI Rollout Toolkit is included free</li></ul>
          <p class="small-note">Not included: Building with Claude, our technical course for developers. Add it and save ${MULTI_DISCOUNT.percent}% on both.</p>
          <a class="btn btn-primary" href="${pre}pricing.html?add=full#checkout">Choose the Workplace bundle</a>
        </div>
        <div class="price" id="scorm">
          <${h}>Your own LMS</${h}>
          <p class="amount">$20,000<small>per year, up to 1,000 staff</small></p>
          <p class="price-lede">Only if you already have a learning management system.</p>
          <ul><li>Every module in the Workplace bundle, as SCORM 2004 files</li><li>Updates included</li><li>Larger organisations by quote</li></ul>
          <a class="btn btn-secondary" href="${pre}contact.html">Ask about SCORM</a>
        </div>
      </div>`;
}

module.exports = { COURSES, TOOLKIT, bySlug, courseCard, courseGrid, priceCards, moduleTotal };
