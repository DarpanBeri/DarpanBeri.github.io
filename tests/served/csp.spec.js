// #44: CSP violation check against the SERVED http origin, where the browser
// actually enforces the <meta> Content-Security-Policy (file:// does not
// reliably). Includes a positive control proving the sentinel can fire.
const { test, expect } = require('@playwright/test');

// Record every CSP violation the page reports, from before any page script runs.
async function armCspSentinel(page) {
  const consoleViolations = [];
  page.on('console', (msg) => {
    if (/Content Security Policy|Refused to/i.test(msg.text())) consoleViolations.push(msg.text());
  });
  await page.addInitScript(() => {
    globalThis.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      globalThis.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return async () => [
    ...(await page.evaluate(() => globalThis.__cspViolations)),
    ...consoleViolations,
  ];
}

test.describe('CSP on the served origin (#44)', () => {
  test('positive control: an injected inline script IS blocked and detected', async ({ page }) => {
    const violations = await armCspSentinel(page);
    await page.goto('/', { waitUntil: 'load' });
    const ran = await page.evaluate(() => {
      globalThis.__inlineRan = false;
      const s = document.createElement('script');
      s.textContent = 'globalThis.__inlineRan = true;';
      document.body.appendChild(s);
      return globalThis.__inlineRan;
    });
    expect(ran).toBe(false); // CSP is really enforced here
    await expect.poll(async () => (await violations()).length).toBeGreaterThan(0);
  });

  test('full interaction pass triggers zero CSP violations', async ({ page }) => {
    const violations = await armCspSentinel(page);
    await page.route('https://formspree.io/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    );
    await page.goto('/', { waitUntil: 'networkidle' });

    // Theme toggle both ways
    const toggle = page.locator('.theme-toggle');
    await toggle.click();
    await toggle.click();

    // Every section + back
    for (const id of ['about', 'work', 'resources', 'contact']) {
      await page.locator(`#${id}`).click();
      await expect(page.locator(`#${id}_scroll`)).toBeVisible();
      await page.locator('.go-back-home').click();
      await expect(page.locator('#index')).toBeVisible();
    }

    // Carousel
    await page.locator('#work').click();
    await page.locator('.carousel__arrow--next').click();
    await page.locator('.carousel__arrow--prev').click();
    await page.locator('#owl-demo .carousel__dot').nth(2).click();

    // Easter egg in and out, then Back/Forward
    await page.locator('.go-back-home').click();
    await page.locator('#resources').click();
    await page.locator('#where-to-find-me').click();
    await expect(page.locator('#where_to_find_me')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goBack();
    await page.goForward();

    // Contact form (mocked Formspree)
    await page.goto('/#contact_scroll', { waitUntil: 'networkidle' });
    await page.locator('#name').fill('CSP');
    await page.locator('#email').fill('csp@example.com');
    await page.locator('#message').fill('sentinel');
    await page.locator('#contactForm button[type="submit"]').click();
    await expect(page.locator('#form-status')).toContainText('Message sent successfully');

    expect(await violations()).toEqual([]);
  });
});
