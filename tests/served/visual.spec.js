// #43: visual / CSS regression coverage. DOM checks are blind to opacity:0
// (a blank page reads as "visible"), so key views are compared to screenshot
// baselines. Baselines are rendered on Linux in CI (fonts differ per OS), so
// this suite only runs on Linux unless PW_VISUAL=1 is set.
//
// Updating baselines after an intentional visual change: run the
// "Update visual baselines" workflow (Actions tab) and commit its artifact,
// or on Linux: npx playwright test --project=served visual --update-snapshots
const { test, expect } = require('@playwright/test');

test.skip(
  process.platform !== 'linux' && !process.env.PW_VISUAL,
  'Visual baselines are Linux-rendered (CI); set PW_VISUAL=1 to run elsewhere.'
);

// Deterministic rendering: no autoplay carousel, no contact video, no animations.
test.use({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });

const SHOT = { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 };

async function settle(page) {
  // Wait for fonts and for images that are actually rendered. Lazy images in
  // hidden sections never load, so only rendered (offsetParent) images count,
  // and each wait is capped so a stuck asset fails the diff, not the run.
  await page.evaluate(async () => {
    await document.fonts.ready;
    const pending = Array.from(document.images).filter(
      (img) => img.offsetParent !== null && !img.complete
    );
    await Promise.all(
      pending.map(
        (img) =>
          new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
            setTimeout(resolve, 5000);
          })
      )
    );
  });
}

async function openView(page, hash = '', theme = 'light') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  await page.goto(`/${hash}`, { waitUntil: 'load' });
  await settle(page);
}

test.describe('Visual regression (#43)', () => {
  for (const theme of ['light', 'dark']) {
    test(`home - ${theme}`, async ({ page }) => {
      await openView(page, '', theme);
      await expect(page).toHaveScreenshot(`home-${theme}.png`, SHOT);
    });
  }

  for (const section of ['about_scroll', 'work_scroll', 'resources_scroll', 'contact_scroll']) {
    test(`section ${section} - light`, async ({ page }) => {
      await openView(page, `#${section}`);
      await expect(page.locator(`#${section}`)).toBeVisible();
      await expect(page).toHaveScreenshot(`${section}-light.png`, SHOT);
    });
  }

  test('work - dark', async ({ page }) => {
    await openView(page, '#work_scroll', 'dark');
    await expect(page).toHaveScreenshot('work_scroll-dark.png', SHOT);
  });

  test('home - mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openView(page);
    await expect(page).toHaveScreenshot('home-mobile.png', SHOT);
  });
});
