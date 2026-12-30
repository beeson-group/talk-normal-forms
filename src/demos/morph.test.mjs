import assert from 'node:assert/strict';
import test from 'node:test';
import { deckSettled, deckUrl, launch } from '../../theme/scripts/chrome.mjs';

// the transforms in the keyframes of the SVG pieces that are moved at the current step
const moves = `Reveal.getCurrentSlide().getAnimations({ subtree: true })
  .filter((move) => move.effect.target instanceof SVGGraphicsElement && !(move.effect.target instanceof SVGSVGElement))
  .flatMap((move) => move.effect.getKeyframes().map((frame) => frame.transform).filter(Boolean))`;

// in Safari with a page zoom other than 100 %, the offset in a CSS matrix() of an SVG element is
// multiplied by the zoom, while the offset in a translate() is not. a piece with its offset in a
// matrix() is thus moved to a wrong place, from which it jumps when the move ends
test('A moved piece of a formula has its offset in a translate(), not in a matrix()', async () => {
  const browser = await launch({ offline: true });
  try {
    const page = await browser.newPage({ width: 1920, height: 1080, motion: true });
    await page.goto(deckUrl('index.html'));
    await page.waitFor(deckSettled);
    const slides = await page.evaluate(`[...document.querySelectorAll('.reveal .slides section[data-morph]')].map((slide) => Reveal.getIndices(slide))`);
    let seen = 0;
    for (const { h, v } of slides) {
      await page.evaluate(`Reveal.slide(${h}, ${v}, -1)`);
      while (await page.evaluate('Reveal.availableFragments().next && Reveal.nextFragment()')) {
        const { f } = await page.evaluate('Reveal.getIndices()');
        for (const transform of await page.evaluate(moves)) {
          seen++;
          for (const [, x, y] of transform.matchAll(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,([^,]+),([^)]+)\)/g)) {
            assert.ok(Number(x) === 0 && Number(y) === 0, `slide ${h + 1}, step ${f + 1}: ${transform}`);
          }
        }
      }
    }
    assert.ok(seen > 0, 'a moved piece was not found');
    assert.deepEqual(page.errors, []);
  } finally {
    await browser.close();
  }
});
