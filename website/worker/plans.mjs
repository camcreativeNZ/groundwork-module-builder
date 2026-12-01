// What we sell on the website, and which modules each yearly plan opens. Prices are US dollars.
// Used by the server (checkout, access), the build (pricing page) and, through the build, the browser.
// Prices are as agreed with Cam (November 2026) and can change before launch: Stripe prices are made
// automatically for each new amount (see priceFor in index.js), so changing a number here is enough.

export const PLANS = {
  foundations: { name: 'Claude Foundations', price: 25, modules: '^F\\d', course: 'claude' },
  full: { name: 'Workplace bundle', price: 99, modules: '^[FPAMLWSGBE]\\d',
    includes: ['claude', 'foundations', 'essentials', 'safe', 'leading', 'small-business', 'educators'] },
  claude: { name: 'Using Claude at work', price: 39, modules: '^[FPAML]\\d', course: 'claude', includes: ['foundations'] },
  essentials: { name: 'AI at Work Essentials', price: 25, modules: '^W\\d', course: 'ai-at-work-essentials' },
  safe: { name: 'Safe AI Use', price: 25, modules: '^S\\d', course: 'safe-ai-use' },
  leading: { name: 'Leading AI at Work', price: 40, modules: '^G\\d', course: 'leading-ai-at-work' },
  'small-business': { name: 'AI for Small Business Owners', price: 30, modules: '^B\\d', course: 'ai-for-small-business' },
  educators: { name: 'AI for Educators', price: 30, modules: '^E\\d', course: 'ai-for-educators' },
  // A whole school: one price a year, for up to `staff` people. Bought on its own, never ticked with other courses.
  'educators-school': { name: 'AI for Educators: school licence', price: 1500, modules: '^E\\d', course: 'ai-for-educators', school: true, staff: 100 },
  building: { name: 'Building with Claude', price: 129, modules: '^D\\d', course: 'building-with-claude' }
};

// The order plans are shown in.
export const PLAN_ORDER = ['full', 'claude', 'foundations', 'essentials', 'safe', 'leading', 'small-business', 'educators', 'building'];

// One-off purchases (not yearly, no seats, no multi-course discount).
export const ONE_OFF = {
  // Free with a Workplace bundle of `freeWithBundleSeats` seats or more.
  toolkit: { name: 'AI Rollout Toolkit', price: 500, file: 'Groundwork-AI-Rollout-Toolkit.zip', updatesDays: 365, freeWithBundleSeats: 50 }
};

// Hold two or more yearly courses and get this much off all of them, renewals included.
// The full suite counts as one course. One-off purchases and SCORM licences are left out.
export const MULTI_DISCOUNT = { percent: 10, minCourses: 2 };

// Volume pricing on yearly courses: this much off from this many learners (biggest first). It adds to the
// multi-course discount, applies at renewal too, and goes up when a team adds seats. Not for school licences.
export const VOLUME = [{ seats: 250, percent: 25 }, { seats: 100, percent: 15 }];
export function volumePercent(seats) { const v = VOLUME.find(function (x) { return seats >= x.seats; }); return v ? v.percent : 0; }

// Founding-customer offer: this much off the first year, for the first `customers` buyers, until `until`
// (a date, YYYY-MM-DD). In the first year a buyer gets the founding offer or their usual discount
// (multi-course plus volume), whichever is bigger; the usual discount then carries on at renewal.
// Set `until` to three months after launch; null turns the offer off. Stripe enforces both limits.
export const FOUNDING = { percent: 20, customers: 50, until: '2027-03-01' };
export function foundingOpen(now) { return !!FOUNDING.until && (now || Date.now()) < Date.parse(FOUNDING.until + 'T00:00:00Z'); }
