/** @type {import('@playwright/test').PlaywrightTestConfig} */
const PORT = 8080;

const config = {
  testDir: './tests',
  reporter: [['list']],
  use: {
    // Set PWHEADED=1 to open a real browser window (used by test:e2e:debug script)
    headless: process.env.PWHEADED !== '1',
    // Set PWSLOWMO=<ms> to slow down each action so you can watch what's being clicked
    // Example: $env:PWSLOWMO=800; npm run test:e2e:debug
    slowMo: process.env.PWSLOWMO ? Number.parseInt(process.env.PWSLOWMO, 10) : 0,
  },
  projects: [
    // Fast suite: loads index.html via file:// (no server). CSP is NOT reliably
    // enforced here, so CSP/visual checks live in the "served" project.
    { name: 'file', testIgnore: ['served/**'] },
    // Served over http://localhost (CSP enforced, like GitHub Pages).
    {
      name: 'served',
      testDir: './tests/served',
      use: { baseURL: `http://localhost:${PORT}` },
    },
  ],
  webServer: {
    command: `npx http-server -p ${PORT} -c-1 -s .`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
};

module.exports = config;
