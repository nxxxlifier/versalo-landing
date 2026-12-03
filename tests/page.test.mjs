// Checks the landing page against the task requirements in a real browser.
//
//   npm test                  builds the site, serves it locally and tests that
//   npm test -- <address>     tests a page that is already online
//
// Needs Google Chrome. Set CHROME_PATH if it is not in the default macOS location.
import puppeteer from 'puppeteer-core';
import { build, preview } from 'astro';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HEADLINE = 'Sell in 30 languages by Friday';
const WIDTHS = [320, 390, 768, 1280];
const BAD_EMAILS = ['nope', 'a@b', 'a b@c.com', '@x.com', 'x@.com'];

let server;
let url = process.argv[2];
if (!url) {
  await build({ logLevel: 'error' });
  server = await preview({ logLevel: 'error' });
  const base = (await import('../astro.config.mjs')).default.base ?? '';
  url = `http://localhost:${server.port}${base.replace(/\/?$/, '/')}`;
}
console.log(`Testing ${url}\n`);

const results = [];
const check = (name, ok, seen = '') => results.push({ name, ok, seen });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();

const problems = [];
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('requestfailed', (r) => problems.push(`failed request: ${r.url()}`));

let navigations = 0;
page.on('framenavigated', (f) => f === page.mainFrame() && navigations++);

const phone = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const submit = () => page.click('#signup-form button[type=submit]');
const fill = async (name, email) => {
  await page.$eval('#name', (el, v) => (el.value = v), name);
  await page.$eval('#email', (el) => (el.value = ''));
  if (email) await page.type('#email', email);
};
// What a visitor can see right now: visible messages, plus the tracking events so far.
const state = () =>
  page.evaluate(() => {
    const visible = (id) => {
      const el = document.getElementById(id);
      return el.hidden ? '' : el.textContent.trim();
    };
    return {
      nameError: visible('name-error'),
      emailError: visible('email-error'),
      success: visible('signup-success'),
      dataLayer: JSON.stringify(window.dataLayer),
    };
  });

try {
  // Layout: nothing may stick out past the edge of the screen.
  for (const width of WIDTHS) {
    await page.setViewport({ ...phone, width, isMobile: width < 700, hasTouch: width < 700 });
    await page.goto(url, { waitUntil: 'load' });
    const m = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const outside = [...document.querySelectorAll('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > vw + 0.5 || r.left < -0.5);
        })
        .map((el) => el.tagName.toLowerCase() + (el.className ? '.' + el.className : ''));
      return { vw, scrollWidth: document.documentElement.scrollWidth, outside };
    });
    check(
      `no sideways scrolling at ${width} px`,
      m.scrollWidth <= m.vw && m.outside.length === 0,
      `page width ${m.scrollWidth}, screen ${m.vw}, sticking out: ${m.outside.join(', ') || 'nothing'}`,
    );
  }

  await page.setViewport(phone);
  await page.goto(url, { waitUntil: 'load' });
  navigations = 0;

  // Content.
  const h1 = await page.$eval('h1', (el) => el.textContent);
  check('headline is exact', h1 === HEADLINE, h1);
  const benefits = (await page.$$('.benefit')).length;
  check('three benefit blocks', benefits === 3, `${benefits} found`);
  const pricing = await page.$eval('#pricing', (el) => el.textContent.replace(/\s+/g, ' ').trim());
  check('pricing card says Starter and $19/month', pricing.includes('Starter') && pricing.includes('$19/month'), pricing.slice(0, 30));

  // Form: empty.
  await submit();
  let s = await state();
  check('empty form shows a name error', s.nameError !== '', s.nameError);
  check('empty form shows an email error', s.emailError !== '', s.emailError);
  check('empty form sends no event and shows no success', s.success === '' && s.dataLayer === '[]', s.dataLayer);
  const gap = await page.evaluate(() => {
    const input = document.getElementById('name').getBoundingClientRect();
    const error = document.getElementById('name-error').getBoundingClientRect();
    return Math.round(error.top - input.bottom);
  });
  check('error sits next to its field', gap >= 0 && gap < 20, `${gap} px below the input`);

  // Form: bad input.
  for (const email of BAD_EMAILS) {
    await fill('Ada', email);
    await submit();
    s = await state();
    check(`invalid email "${email}" is rejected`, s.emailError !== '' && s.success === '' && s.dataLayer === '[]', s.emailError);
  }
  await fill('   ', 'ada@store.com');
  await submit();
  s = await state();
  check('name made only of spaces is rejected', s.nameError !== '' && s.success === '' && s.dataLayer === '[]', s.nameError);

  // Form: valid.
  await fill('Ada Lovelace', 'ada@store.com');
  await page.keyboard.press('Enter');
  await new Promise((r) => setTimeout(r, 300));
  s = await state();
  check('valid form shows the success message', s.success !== '', s.success);
  check('valid form clears the errors', s.nameError === '' && s.emailError === '');
  check('valid form sends exactly one generate_lead event', s.dataLayer === '[{"event":"generate_lead","plan":"starter"}]', s.dataLayer);
  check('valid form does not reload the page', navigations === 0 && page.url() === url, `${navigations} navigations`);

  // Tags for search engines and link previews.
  const meta = await page.evaluate(() => {
    const read = (selector, attr) => document.querySelector(selector)?.getAttribute(attr) ?? '';
    return {
      'page title': document.title,
      'meta description': read('meta[name=description]', 'content'),
      'og:title': read('meta[property="og:title"]', 'content'),
      'og:description': read('meta[property="og:description"]', 'content'),
      'og:image': read('meta[property="og:image"]', 'content'),
      'canonical link': read('link[rel=canonical]', 'href'),
    };
  });
  for (const [name, value] of Object.entries(meta)) {
    check(`${name} is set`, value !== '', value.length > 60 ? value.slice(0, 60) + '...' : value);
  }

  check('no console errors or failed requests', problems.length === 0, problems.join(' | '));
} finally {
  await browser.close();
  await server?.stop();
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.seen ? `  (${r.seen})` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
