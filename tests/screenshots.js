// The Glasshouse Rain v0.4.0 — capture menu + active-play shots
// into docs/screenshots/ for README + eye inspection.
import { launchGame } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const game = await launchGame({ width: 1280, height: 720 });
try {
  await game.goto();
  await game.page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    await game.goto(`?level=${n}&unlock=1`);
    await game.page.waitForTimeout(700);
    await game.shot(path.join(SHOTS, n === 1 ? 'gameplay-1280x720.png' : `glasshouse${n}-1280x720.png`));
  }
  // motion sequence: turn -> rain flow -> pots drinking (house 6)
  await game.goto('?level=6&unlock=1');
  await game.page.waitForTimeout(600);
  await game.page.keyboard.press(' ');
  await game.page.waitForTimeout(120);
  await game.shot(path.join(SHOTS, 'motion-1-turn.png'));
  await game.page.evaluate(() => { window.__glasshouse.rotate(2); window.__glasshouse.rotate(2); });
  await game.page.waitForTimeout(450);
  await game.page.keyboard.press('Enter');
  await game.page.waitForTimeout(750);
  await game.shot(path.join(SHOTS, 'motion-2-rain.png'));
  await game.page.waitForTimeout(1600);
  await game.shot(path.join(SHOTS, 'motion-3-result.png'));
  console.log('screenshots: done, errors=' + game.errors.length);
} finally { await game.close(); }
