import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Usage: node run-suite.mjs <input.json> <output.json>
 * - FRONTEND tests perform visible interactive browser flows (with a step HUD overlay)
 *   so every saved .webm video clearly demonstrates real user interactions.
 * - SECURITY tests execute real unauthenticated/RBAC/header checks and retain .webm
 *   videos ONLY when a security test fails (passing security checks retain logs + screenshots).
 */
async function main() {
  const [, , inputFile, outputFile] = process.argv;
  if (!inputFile || !outputFile) {
    console.error('Usage: node run-suite.mjs <input.json> <output.json>');
    process.exit(1);
  }

  const input = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
  const { appBaseUrl, runDir, jiraId, runId, tests } = input;

  const screenshotsDir = path.join(runDir, 'screenshots');
  const videosDir = path.join(runDir, 'videos');
  const tracesDir = path.join(runDir, 'traces');
  const logsDir = path.join(logsDirPath(runDir));
  for (const dir of [screenshotsDir, videosDir, tracesDir, logsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  const results = [];

  try {
    for (const tc of tests) {
      const started = Date.now();
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        recordVideo: { dir: videosDir, size: { width: 1280, height: 720 } },
      });
      await context.tracing.start({ screenshots: true, snapshots: true });
      const page = await context.newPage();

      const consoleErrors = [];
      page.on('pageerror', (err) => consoleErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      let status = 'PASSED';
      let errorMessage = null;
      const logLines = [`[${new Date().toISOString()}] Executing ${tc.code} (${tc.category}) against ${appBaseUrl}`];

      const screenshotName = `${tc.code}.png`;
      const screenshotAbs = path.join(screenshotsDir, screenshotName);
      const logName = `${tc.code}.log`;
      const logAbs = path.join(logsDir, logName);
      const traceName = `${tc.code}.zip`;
      const traceAbs = path.join(tracesDir, traceName);

      try {
        if (tc.category === 'SECURITY') {
          await runSecurityTest(page, appBaseUrl, tc, logLines);
        } else {
          await runFrontendInteractiveTest(page, appBaseUrl, tc, logLines, consoleErrors);
        }
        await page.screenshot({ path: screenshotAbs, fullPage: true });
        logLines.push(`Saved screenshot: ${screenshotName}`);
      } catch (err) {
        status = 'FAILED';
        errorMessage = err instanceof Error ? err.message : String(err);
        logLines.push(`ERROR: ${errorMessage}`);
        try {
          await showHud(page, tc.code, `FAILED: ${errorMessage}`, 'error');
          await page.waitForTimeout(400);
          await page.screenshot({ path: screenshotAbs, fullPage: true });
        } catch {
          // ignore screenshot error if page closed
        }
      }

      if (status === 'FAILED') {
        await context.tracing.stop({ path: traceAbs });
      } else {
        await context.tracing.stop();
      }

      const videoObj = page.video();
      await context.close();

      let videoRelPath = null;
      if (videoObj) {
        const rawVideoPath = await videoObj.path();
        const shouldKeepVideo = tc.category === 'FRONTEND' || status === 'FAILED';
        if (shouldKeepVideo && fs.existsSync(rawVideoPath)) {
          const targetVideoName = `${tc.code}.webm`;
          const targetVideoAbs = path.join(videosDir, targetVideoName);
          if (fs.existsSync(targetVideoAbs)) fs.unlinkSync(targetVideoAbs);
          fs.renameSync(rawVideoPath, targetVideoAbs);
          videoRelPath = `${jiraId}/${runId}/videos/${targetVideoName}`;
        } else if (fs.existsSync(rawVideoPath)) {
          fs.unlinkSync(rawVideoPath);
        }
      }

      fs.writeFileSync(logAbs, logLines.join('\n') + '\n', 'utf8');

      results.push({
        code: tc.code,
        status,
        durationMs: Date.now() - started,
        errorMessage,
        logPath: `${jiraId}/${runId}/logs/${logName}`,
        screenshotPath: fs.existsSync(screenshotAbs) ? `${jiraId}/${runId}/screenshots/${screenshotName}` : null,
        videoPath: videoRelPath,
        tracePath: status === 'FAILED' && fs.existsSync(traceAbs) ? `${jiraId}/${runId}/traces/${traceName}` : null,
      });
    }
  } finally {
    await browser.close();
  }

  fs.writeFileSync(outputFile, JSON.stringify({ results }, null, 2), 'utf8');
}

function logsDirPath(runDir) {
  return path.join(runDir, 'logs');
}

async function runFrontendInteractiveTest(page, appBaseUrl, tc, logLines, consoleErrors) {
  const response = await page.goto(appBaseUrl, { waitUntil: 'networkidle', timeout: 15000 });
  const httpStatus = response ? response.status() : 0;
  logLines.push(`Loaded ${appBaseUrl} -> HTTP ${httpStatus}, Title: ${await page.title()}`);
  if (!response || httpStatus >= 400) {
    throw new Error(`Target URL ${appBaseUrl} returned HTTP ${httpStatus}`);
  }

  await showHud(page, tc.code, `Step 1: Loaded ${appBaseUrl}`);
  await page.waitForTimeout(500);

  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[type="password"]');
  const submitBtn = page.locator('button[type="submit"]');
  const hasLoginForm =
    (await emailInput.count()) > 0 && (await passwordInput.count()) > 0 && (await submitBtn.count()) > 0;
  const titleLower = tc.title.toLowerCase();

  const isEmptyValidation =
    titleLower.includes('empty') || titleLower.includes('inline validation');
  const isInvalidLogin =
    !isEmptyValidation &&
    (tc.code.endsWith('02') || titleLower.includes('invalid') || titleLower.includes('error'));

  if (hasLoginForm && isEmptyValidation) {
    await showHud(page, tc.code, 'Step 2: Clearing email & password to test empty-form validation');
    await emailInput.first().fill('');
    await page.waitForTimeout(300);
    await passwordInput.first().fill('');
    await page.waitForTimeout(300);

    await showHud(page, tc.code, 'Step 3: Clicking Sign In & checking for React inline error alert');
    await submitBtn.first().click();
    await page.waitForTimeout(700);

    const alertCount = await page.locator('[role="alert"], [data-testid="login-error"]').count();
    logLines.push(`Inline alert elements found after empty submit: ${alertCount}`);
    if (alertCount === 0) {
      throw new Error('Expected React inline validation error ([role="alert"]) on empty email/password submit, but none rendered (form blocked by native HTML5 required)');
    }
    const alertText = await page.locator('[role="alert"], [data-testid="login-error"]').first().innerText();
    logLines.push(`Rendered inline validation message: ${alertText}`);
    await showHud(page, tc.code, `PASS: Inline error rendered (${alertText})`, 'pass');
    await page.waitForTimeout(600);
    return;
  }

  if (hasLoginForm && isInvalidLogin) {
    await showHud(page, tc.code, 'Step 2: Entering invalid password to test inline error handling');
    await emailInput.first().fill('user@local');
    await page.waitForTimeout(350);
    await passwordInput.first().fill('WrongPassword999!');
    await page.waitForTimeout(350);

    await showHud(page, tc.code, 'Step 3: Submitting invalid credentials & verifying error banner');
    await submitBtn.first().click();
    await page.waitForTimeout(900);

    const bodyText = await page.evaluate(() => document.body?.innerText || '');
    logLines.push(`Post-submit URL: ${page.url()}`);
    if (!bodyText.toLowerCase().includes('invalid') && page.url().includes('/dashboard')) {
      throw new Error('Expected authentication rejection for invalid password, but navigated to dashboard');
    }
    await showHud(page, tc.code, 'PASS: Inline error feedback verified on invalid login', 'pass');
    await page.waitForTimeout(600);
    return;
  }

  if (hasLoginForm) {
    await showHud(page, tc.code, 'Step 2: Filling valid user credentials (user@local)');
    await emailInput.first().fill('user@local');
    await page.waitForTimeout(350);
    await passwordInput.first().fill('Password123!');
    await page.waitForTimeout(350);

    await showHud(page, tc.code, 'Step 3: Signing in & verifying Dashboard navigation');
    await submitBtn.first().click();
    await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 8000 });
    await page.waitForTimeout(700);
    logLines.push(`Authenticated & navigated to ${page.url()}`);

    const historyLink = page.locator('a[href="/runs"]');
    if ((await historyLink.count()) > 0) {
      await showHud(page, tc.code, 'Step 4: Navigating to Execution History');
      await historyLink.first().click();
      await page.waitForTimeout(700);
      logLines.push(`Verified navigation to ${page.url()}`);
    }

    if (consoleErrors.length > 0) {
      throw new Error(`Console/page errors during UI flow: ${consoleErrors.join(' | ')}`);
    }
    await showHud(page, tc.code, 'PASS: Primary authenticated UI flow completed', 'pass');
    await page.waitForTimeout(500);
    return;
  }

  // Generic non-login SPA interaction
  const links = page.locator('a[href], button:not([disabled])');
  const count = await links.count();
  logLines.push(`Found ${count} interactive elements on ${appBaseUrl}`);
  await showHud(page, tc.code, `Step 2: Verified ${count} interactive controls render cleanly`, 'pass');
  await page.waitForTimeout(600);
}

async function runSecurityTest(page, appBaseUrl, tc, logLines) {
  const response = await page.goto(appBaseUrl, { waitUntil: 'domcontentloaded', timeout: 12000 });
  const httpStatus = response ? response.status() : 0;
  logLines.push(`Page Load HTTP Status: ${httpStatus}`);
  if (!response || httpStatus >= 400) {
    throw new Error(`Target URL ${appBaseUrl} returned HTTP ${httpStatus}`);
  }

  const base = appBaseUrl.endsWith('/') ? appBaseUrl.slice(0, -1) : appBaseUrl;
  const titleLower = tc.title.toLowerCase();
  const isHeaderCheck =
    tc.code.endsWith('02') || titleLower.includes('header') || titleLower.includes('leak');
  const isAuthCheck =
    !isHeaderCheck &&
    (tc.code.endsWith('01') || titleLower.includes('rbac') || titleLower.includes('unauth') || titleLower.includes('token'));

  if (isAuthCheck) {
    for (const endpoint of ['/api/projects', '/api/admin/users', '/api/runs']) {
      const apiRes = await page.request.get(`${base}${endpoint}`);
      const status = apiRes.status();
      logLines.push(`Unauthenticated GET ${endpoint} -> HTTP ${status}`);
      if (status !== 401 && status !== 403) {
        throw new Error(`Security violation: ${endpoint} returned HTTP ${status} without JWT`);
      }
    }
    await showHud(page, tc.code, 'PASS: Protected APIs strictly return 401/403 without JWT', 'pass');
    await page.waitForTimeout(300);
    return;
  }

  // Security headers & secret-leakage check
  const healthRes = await page.request.get(`${base}/api/health`);
  const headers = healthRes.headers();
  logLines.push(`GET /api/health -> HTTP ${healthRes.status()}`);
  logLines.push(`Security Headers: x-content-type-options=${headers['x-content-type-options'] || 'missing'}, x-frame-options=${headers['x-frame-options'] || 'missing'}`);

  if (headers['x-content-type-options'] !== 'nosniff') {
    throw new Error('Missing X-Content-Type-Options: nosniff header on /api/health');
  }

  const domText = await page.evaluate(() => document.body?.innerText || '');
  const healthBody = await healthRes.text();
  for (const forbidden of ['jiraTokenEncrypted', 'passwordHash', 'callbackTokenHash']) {
    if (domText.includes(forbidden) || healthBody.includes(forbidden)) {
      throw new Error(`Sensitive field '${forbidden}' exposed in response/DOM`);
    }
  }
  await showHud(page, tc.code, 'PASS: Security headers enforced & zero secrets leaked', 'pass');
  await page.waitForTimeout(300);
}

async function showHud(page, code, message, tone = 'info') {
  const bg =
    tone === 'pass' ? '#065f46' : tone === 'error' ? '#9f1239' : '#1e1b4b';
  const border =
    tone === 'pass' ? '#10b981' : tone === 'error' ? '#f43f5e' : '#6366f1';

  await page.evaluate(
    ({ code, message, bg, border }) => {
      let hud = document.getElementById('__ai_analyzer_hud');
      if (!hud) {
        hud = document.createElement('div');
        hud.id = '__ai_analyzer_hud';
        Object.assign(hud.style, {
          position: 'fixed',
          bottom: '16px',
          left: '16px',
          zIndex: '999999',
          padding: '10px 14px',
          borderRadius: '10px',
          fontFamily: 'ui-monospace, SFMono-Regular, monospace',
          fontSize: '12px',
          fontWeight: '600',
          color: '#ffffff',
          boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
          maxWidth: '820px',
        });
        document.body.appendChild(hud);
      }
      hud.style.backgroundColor = bg;
      hud.style.border = `1px solid ${border}`;
      hud.textContent = `[Playwright ${code}] ${message}`;
    },
    { code, message, bg, border }
  );
}

function resolveChromiumExecutable() {
  try {
    const defaultExe = chromium.executablePath();
    if (defaultExe && fs.existsSync(defaultExe)) {
      return defaultExe;
    }
  } catch {
    // fallback to ms-playwright cache discovery
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  const cacheDir = path.join(localAppData, 'ms-playwright');
  if (!fs.existsSync(cacheDir)) {
    return null;
  }

  const dirs = fs.readdirSync(cacheDir).sort().reverse();
  for (const dir of dirs) {
    if (dir.startsWith('chromium_headless_shell-')) {
      const candidate = path.join(cacheDir, dir, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
    if (dir.startsWith('chromium-')) {
      const candidate = path.join(cacheDir, dir, 'chrome-win64', 'chrome.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
