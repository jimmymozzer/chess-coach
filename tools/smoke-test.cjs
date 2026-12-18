// Smoke test: This week tab against a mocked Supabase. Run: node tools/smoke-test.cjs
// Needs Playwright (global: NODE_PATH=$(npm root -g)) and a built app/bundle.html (pnpm bundle in app/).
const { chromium } = require('playwright');
const path = require('path');

let failed = 0;
const check = (name, ok, extra = '') => {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + extra));
  if (!ok) failed++;
};

const M = (task_id, core, position, area, title, minutes, level = 1) => ({
  task_id, core, position, area, title, detail: null, url: 'https://lichess.org/training/' + task_id, minutes, level,
});
const menu = [
  M('s1', true, 1, 'strategy', 'Pawn structure study', 20),
  M('t2', false, 2, 'tactics', 'Extra puzzle set', 15),
  M('t1', true, 1, 'tactics', 'Puzzle Streak warm-up', 30),
  M('p2', false, 2, 'play', 'Blitz for fun', 15),
  M('p1', true, 1, 'play', 'Rapid game and review', 45, 7),
  M('o1', true, 1, 'openings', 'Review your repertoire', 20),
  M('e1', true, 1, 'endgames', 'King and pawn basics', 20),
];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  // Real coach_state always returns two prev_weeks; an empty week has hours 0 and a null share.
  const EMPTY_PREV = [
    { week: '2026-11-30', hours: 0, hard_or_missing_share: null },
    { week: '2026-12-07', hours: 0, hard_or_missing_share: null },
  ];
  const state = { logs: [], prev: EMPTY_PREV, calls: [], fail: null };
  await ctx.route('https://kovitqcdtbxyfvdqmsnu.supabase.co/**', (r) => {
    const fn = r.request().url().split('/rpc/')[1];
    const body = r.request().postDataJSON() || {};
    const json = (status, obj) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
    if (body.p_code && body.p_code !== 'good') return json(400, { message: 'wrong code' });
    if (state.fail && fn === state.fail) return json(500, { message: 'mock failure' });
    if (fn === 'coach_state') {
      state.calls.push(['state', body]);
      return json(200, { menu, logs: state.logs, prev_weeks: state.prev });
    }
    if (fn === 'coach_log') {
      state.calls.push(['log', body]);
      state.logs.push({ id: body.p_id, at: new Date().toISOString(), task_id: body.p_task, minutes: body.p_minutes, feel: body.p_feel, note: body.p_note, source: 'app' });
      return json(200, null);
    }
    if (fn === 'coach_unlog') {
      state.calls.push(['unlog', body]);
      state.logs = state.logs.filter((l) => l.id !== body.p_id);
      return json(200, null);
    }
    return json(404, { message: 'unmocked ' + fn });
  });

  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));
  await page.goto('file://' + path.resolve(__dirname, '../app/bundle.html'));

  // Wrong code
  await page.getByPlaceholder('Access code').fill('nope');
  await page.getByRole('button', { name: 'Open' }).click();
  await page.getByText("That code didn't match.").waitFor({ timeout: 5000 }).catch(() => {});
  check('wrong code message', (await page.getByText("That code didn't match.").count()) === 1);

  // Right code
  await page.getByPlaceholder('Access code').fill('good');
  await page.getByRole('button', { name: 'Open' }).click();
  await page.getByRole('heading', { name: 'Play and review' }).waitFor({ timeout: 5000 }).catch(() => {});
  const heads = await page.locator('h3').allTextContents();
  check('area headings in order', JSON.stringify(heads) === JSON.stringify(['Play and review', 'Tactics', 'Endgames', 'Strategy', 'Openings']), JSON.stringify(heads));
  check('asked for week 2026-12-14', state.calls.some((c) => c[0] === 'state' && c[1].p_week === '2026-12-14'), JSON.stringify(state.calls[0]));
  check('extras label shown', (await page.getByText('Extras').count()) >= 2);
  check('task level shown as text', (await page.getByText('45 min · Level 7', { exact: true }).count()) === 1);
  const playText = await page.locator('section').filter({ has: page.getByRole('heading', { name: 'Play and review' }) }).innerText().catch(() => '');
  check('core before extra in area', playText.indexOf('Rapid game and review') >= 0 && playText.indexOf('Rapid game and review') < playText.indexOf('Blitz for fun'), playText);
  check('task link opens in new tab', (await page.locator('a[target="_blank"][href^="https://lichess.org"]').count()) >= 1);
  check('bar starts at 0.0 h of 4 h', (await page.getByText('0.0 h of 4 h').count()) === 1);
  await page.screenshot({ path: path.resolve(__dirname, '../shots/this-week.png'), fullPage: true });

  // Log 30 min, About right
  await page.getByRole('button', { name: /Puzzle Streak warm-up/ }).click();
  await page.getByRole('button', { name: '30', exact: true }).click();
  await page.getByRole('button', { name: 'About right' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('0.5 h of 4 h').waitFor({ timeout: 5000 }).catch(() => {});
  const lc = state.calls.find((c) => c[0] === 'log');
  check('coach_log p_minutes 30 p_feel right', !!lc && lc[1].p_minutes === 30 && lc[1].p_feel === 'right' && lc[1].p_task === 't1', JSON.stringify(lc));
  check('bar reads 0.5 h of 4 h', (await page.getByText('0.5 h of 4 h').count()) === 1);
  check('logged task shows tick and minutes', (await page.getByText('Logged 30 min').count()) === 1);

  // Log 240 more via custom
  await page.getByRole('button', { name: /Rapid game and review/ }).click();
  await page.getByPlaceholder('Minutes').fill('240');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('On track').waitFor({ timeout: 5000 }).catch(() => {});
  check('on track shown', (await page.getByText('On track').count()) >= 1);
  check('bonus shown', (await page.getByText('+0.5 h bonus').count()) === 1);

  // Something else
  await page.getByRole('button', { name: 'I did something else' }).click();
  await page.getByPlaceholder('What did you do?').fill('Watched a lecture');
  await page.getByRole('button', { name: '15', exact: true }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForTimeout(500);
  const sc = state.calls.filter((c) => c[0] === 'log').pop();
  check('something else logged with no task and note', sc[1].p_task === null && sc[1].p_note === 'Watched a lecture' && sc[1].p_minutes === 15, JSON.stringify(sc));

  // Remove the 240 entry
  await page.getByRole('button', { name: /Rapid game and review/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).first().click();
  await page.waitForTimeout(500);
  check('coach_unlog called', state.calls.some((c) => c[0] === 'unlog'));

  check('no burnout banner with two empty previous weeks', (await page.getByText(/full or tough couple of weeks/).count()) === 0);

  // A failed save keeps the sheet open, shows a calm message and leaves the total alone
  const before = (await page.getByText(/ h of 4 h/).first().innerText()).trim();
  state.fail = 'coach_log';
  await page.getByRole('button', { name: /King and pawn basics/ }).click();
  await page.getByRole('button', { name: '20', exact: true }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText("That didn't save. Check your connection and try again.").first().waitFor({ timeout: 5000 }).catch(() => {});
  check('failed save shows calm message', (await page.getByRole('dialog').getByText("That didn't save. Check your connection and try again.").count()) === 1);
  check('failed save keeps the sheet open', (await page.getByRole('dialog').count()) === 1);
  state.fail = null;
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  check('retry saves and closes the sheet', (await page.getByRole('dialog').count()) === 0 && (await page.getByText('Logged 20 min').count()) === 1);

  // A failed removal puts the entry back and says so
  state.fail = 'coach_unlog';
  await page.getByRole('button', { name: /King and pawn basics/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).first().click();
  await page.getByRole('dialog').getByText("That didn't come off. Check your connection and try again.").waitFor({ timeout: 5000 }).catch(() => {});
  check('failed remove shows calm message', (await page.getByText("That didn't come off. Check your connection and try again.").count()) === 1);
  check('failed remove restores the entry', (await page.getByRole('dialog').getByText('20 min').count()) === 1);
  state.fail = null;
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  check('retry removes the entry', (await page.getByText('Logged 20 min').count()) === 0);
  check('total back to where it was', (await page.getByText(/ h of 4 h/).first().innerText()).trim() === before);

  // Burnout banner
  state.prev = [
    { week: '2026-11-30', hours: 20, hard_or_missing_share: 0 },
    { week: '2026-12-07', hours: 19, hard_or_missing_share: 0 },
  ];
  await page.reload();
  await page.getByText("It's been a full or tough couple of weeks. How about a lighter one? Next week's menu will be shorter.").waitFor({ timeout: 5000 }).catch(() => {});
  check('burnout banner', (await page.getByText("It's been a full or tough couple of weeks. How about a lighter one? Next week's menu will be shorter.").count()) === 1);
  await page.screenshot({ path: path.resolve(__dirname, '../shots/this-week-banner.png'), fullPage: true });

  // Two real weeks, mostly hard or missing, also trips it; one empty week does not
  state.prev = [
    { week: '2026-11-30', hours: 0, hard_or_missing_share: null },
    { week: '2026-12-07', hours: 5, hard_or_missing_share: 1 },
  ];
  await page.reload();
  await page.getByRole('heading', { name: 'Play and review' }).waitFor({ timeout: 5000 }).catch(() => {});
  check('one empty week and one hard week: no banner', (await page.getByText(/full or tough couple of weeks/).count()) === 0);
  state.prev = [
    { week: '2026-11-30', hours: 5, hard_or_missing_share: 0.6 },
    { week: '2026-12-07', hours: 6, hard_or_missing_share: 1 },
  ];
  await page.reload();
  await page.getByText(/full or tough couple of weeks/).waitFor({ timeout: 5000 }).catch(() => {});
  check('two real hard weeks: banner', (await page.getByText(/full or tough couple of weeks/).count()) === 1);

  check('no page errors', errs.length === 0, errs.join('; '));
  await b.close();
  console.log(failed ? failed + ' check(s) failed' : 'all checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
