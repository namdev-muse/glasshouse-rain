// The Glasshouse Rain v1.0.0 — headless render check: menu over the
// live rainy glasshouse, real keyboard/click turns, named denial,
// a failed rain naming the dry pot, unsealed system chips, solver-
// line clears of every glasshouse (incl. the M4 system houses),
// size sweep, no console errors.
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;

async function waitResult() {
  await page.waitForFunction(() => !window.__glasshouse.animating, null, { timeout: 15000 });
  await page.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 15000 });
  await page.waitForTimeout(250);
}

try {
  await game.goto();
  check('hook reports v1.0.0', await page.evaluate(() => window.__glasshouse.version) === '1.0.0');
  check('menu shows title', (await page.textContent('#menu-board h1')).includes('Glasshouse'));
  check('menu seed-packet cards for 12 glasshouses',
    await page.locator('#menu-cards .card').count() === 12);
  check('menu groups the day dawn/morning/storm-dusk',
    (await page.locator('.group-title').allTextContents()).join(' ').includes('storm-dusk'));
  const menuSys = await page.textContent('#menu-systems');
  check('unsealed system chips on menu name their houses',
    menuSys.includes('Cracked gutters — glasshouse 10') &&
    menuSys.includes('Delicate pots — glasshouse 11') &&
    menuSys.includes('The storm gust — glasshouse 12') &&
    !menuSys.includes('sealed'));
  check('accessibility toggles present',
    await page.locator('#set-shake').count() === 1 &&
    await page.locator('#set-flash').count() === 1 &&
    await page.locator('#set-sound').count() === 1 &&
    await page.locator('#set-volume').count() === 1);
  await page.waitForTimeout(600);
  check('menu board fits 720p without scrolling',
    await page.evaluate(() => {
      const b = document.getElementById('menu-board');
      return b.scrollHeight <= b.clientHeight + 2;
    }));
  const fps = await page.evaluate(() => new Promise((res) => {
    let frames = 0; const t0 = performance.now();
    const tick = () => { frames++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else res(frames / 1.5); };
    requestAnimationFrame(tick);
  }));
  check('scene renders at 25+ fps headless', fps >= 25, fps.toFixed(1) + ' fps');
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));

  // Glasshouse 1: keyboard turn, click turn, fixed denial, dry rain.
  await game.goto('?level=1&unlock=1');
  check('glasshouse 1 starts in play',
    await page.evaluate(() => window.__glasshouse.screen) === 'play');
  check('hands pips match budget',
    await page.locator('#hud-pips .pip').count() ===
    await page.evaluate(() => window.__glasshouse.budget));
  check('par pip ringed', await page.locator('#hud-pips .pip.par').count() === 1);
  check('pause/mute buttons labelled in words',
    (await page.textContent('#btn-pause')).includes('Pause') &&
    /Sound|Muted/.test(await page.textContent('#btn-mute')));
  check('rain button labelled', /Let it rain/.test(await page.textContent('#btn-rain')));
  check('label names the fern',
    (await page.textContent('#label-pots')).includes('Maidenhair Fern'));
  await page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'gameplay-1280x720.png'));

  await page.keyboard.press(' '); // Space turns the gutter under the cursor
  await page.waitForTimeout(300);
  check('Space turn spends one hand',
    await page.evaluate(() => window.__glasshouse.handsUsed) === 1);
  const c1 = await page.evaluate(() => window.__glasshouse.tileCenter(1));
  await page.mouse.click(c1.x, c1.y);
  await page.waitForTimeout(300);
  check('click turn spends one hand',
    await page.evaluate(() => window.__glasshouse.handsUsed) === 2);
  const fixedIdx = LEVELS[0].tiles.findIndex((t) => t.fixed);
  const cf = await page.evaluate((i) => window.__glasshouse.tileCenter(i), fixedIdx);
  await page.mouse.click(cf.x, cf.y);
  await page.waitForTimeout(300);
  check('fixed iron denial toasts by name',
    /fixed iron/.test(await page.textContent('#toast')));
  check('denial costs no hands',
    await page.evaluate(() => window.__glasshouse.handsUsed) === 2);

  await page.keyboard.press('Enter'); // rain with hands left: allowed, and dry
  await page.waitForTimeout(650);
  await game.shot(path.join(SHOTS, 'rain-flow-1280x720.png'));
  await waitResult();
  check('unfinished line rains dry', await page.evaluate(() => !window.__glasshouse.cleared));
  check('fail card names the dry fern',
    /Maidenhair Fern stayed dry/.test(await page.textContent('#result-reasons')));
  await game.shot(path.join(SHOTS, 'dry-1280x720.png'));
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  check('R restarts free',
    await page.evaluate(() => window.__glasshouse.handsUsed === 0 &&
      !window.__glasshouse.rained && window.__glasshouse.screen === 'play'));

  // Solver lines clear every glasshouse at par, rank S.
  for (let i = 0; i < LEVELS.length; i++) {
    await game.goto(`?level=${i + 1}&unlock=1`);
    if (i >= 2) {
      await page.waitForTimeout(500);
      await game.shot(path.join(SHOTS, `glasshouse${i + 1}-1280x720.png`));
    }
    if (i >= 9) {
      const labelSys = await page.textContent('#label-systems');
      const want = i === 9 ? ['Cracked gutters']
        : i === 10 ? ['Cracked gutters', 'Delicate pots']
        : ['Cracked gutters', 'Delicate pots', 'The storm gust'];
      check(`glasshouse ${i + 1} label chips name its live systems`,
        want.every((w) => labelSys.includes(w)) && !labelSys.includes('sealed'),
        labelSys);
    }
    if (i === 10) {
      check('delicate pot named as one-feed on the label',
        (await page.textContent('#label-pots')).includes('Variegated Myrtle (delicate — one feed)'));
    }
    const { path: turns } = solve(LEVELS[i]);
    for (const idx of turns) {
      await page.evaluate((j) => window.__glasshouse.rotate(j), idx);
      await page.waitForTimeout(215);
    }
    check(`glasshouse ${i + 1} solver line spends par ${LEVELS[i].par}`,
      await page.evaluate(() => window.__glasshouse.handsUsed === window.__glasshouse.par));
    await page.keyboard.press('Enter');
    if (i === 2 || i === LEVELS.length - 1) {
      await page.waitForTimeout(900);
      await game.shot(path.join(SHOTS, `rain-flow${i + 1}-1280x720.png`));
    }
    await waitResult();
    check(`glasshouse ${i + 1} cleared at par`,
      await page.evaluate(() => window.__glasshouse.cleared));
    check(`glasshouse ${i + 1} rank seal S`,
      (await page.textContent('#result-seal')).trim() === 'S');
    if (i === 11) {
      check('storm result line names the gust and the held line',
        /gust turned the loose elbow/.test(await page.textContent('#result-line')));
    }
    if (i === LEVELS.length - 1) await game.shot(path.join(SHOTS, 'cleared-1280x720.png'));
  }

  // Pause + mute through the keyboard.
  await game.goto('?level=2&unlock=1');
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  check('P pauses', await page.locator('#paused').isVisible());
  await page.keyboard.press('p');
  await page.waitForTimeout(200);
  check('P resumes', !(await page.locator('#paused').isVisible()));
  await page.keyboard.press('m');
  await page.waitForTimeout(200);
  check('M mutes', /Muted/.test(await page.textContent('#btn-mute')));

  // Size sweep.
  for (const [w, h, name] of [[2560, 1080, 'gameplay-2560x1080.png'], [1080, 2340, 'gameplay-1080x2340.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await game.goto('?level=12&unlock=1');
    await page.waitForTimeout(700);
    check(`renders at ${w}x${h}`,
      await page.evaluate(() => window.__glasshouse.screen) === 'play');
    if (h > w) {
      const overlap = await page.evaluate(() => {
        const a = document.getElementById('label').getBoundingClientRect();
        const b = document.getElementById('hud').getBoundingClientRect();
        return a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left;
      });
      check('portrait label clears the HUD', !overlap);
    }
    await game.shot(path.join(SHOTS, name));
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  check('no console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
summary();
