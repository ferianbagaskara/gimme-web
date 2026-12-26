import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

function resolveChromeExecutable() {
  const candidates = [
    process.env.GIMERRA_CHROME_PATH,
    'D:\\ai-tools\\tmp\\filmmi-chrome\\chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    failures.push(message);
    console.error(`  FAIL: ${message}`);
  }
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let filePath = path.join(rootDir, decodeURIComponent(reqUrl.pathname));
      if (reqUrl.pathname === '/' || !path.extname(filePath)) {
        filePath = path.join(rootDir, 'index.html');
      }
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function attachErrorCollectors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.addInitScript(() => {
    window.__CSP_VIOLATIONS__ = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__CSP_VIOLATIONS__.push(`${e.violatedDirective} (${e.blockedURI || 'inline'})`);
    });
  });
  return errors;
}

async function getCspViolations(page) {
  return page.evaluate(() => window.__CSP_VIOLATIONS__ || []);
}

async function setTheme(page, mode) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const targetName = mode === 'dark' ? 'Dark' : 'Light';
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: targetName }).click();
  await page.keyboard.press('Escape');
}

async function runSuite() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist/ not found. Run npm run build first.');
  }
  const executablePath = resolveChromeExecutable();

  const distHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  assert(
    distHtml.includes('http-equiv="Content-Security-Policy"'),
    'dist/index.html contains production CSP meta tag'
  );
  assert(!/\sstyle="/i.test(distHtml), 'dist/index.html has zero inline style attributes');

  const { server, url } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    // ------------------------------------------------------------------
    // 1. Responsive & Theme Matrix (320 / 390 / 768 / 960 / 1440 x Light/Dark)
    // ------------------------------------------------------------------
    console.log('Running responsive & theme matrix...');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = attachErrorCollectors(page);
    await page.goto(url, { waitUntil: 'networkidle' });

    // Load example library
    await page.getByRole('button', { name: 'Load example library' }).click();
    await page.getByRole('heading', { name: 'Overview' }).waitFor();

    const widths = [320, 390, 768, 960, 1440];
    for (const theme of ['light', 'dark']) {
      await setTheme(page, theme);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(80);

        // Overview tab
        const ovTab = page
          .locator('nav:visible')
          .getByRole('button', { name: 'Overview' });
        await ovTab.click();
        await page.waitForTimeout(60);

        const metrics = await page.evaluate(() => {
          const docOverflow =
            document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
          const header = document.querySelector('header');
          const headerRect = header.getBoundingClientRect();
          const mainRect = document.querySelector('main').getBoundingClientRect();
          const h1 = document.querySelector('main h1');
          const h1Style = h1 ? getComputedStyle(h1) : null;
          const kpiCards = Array.from(document.querySelectorAll('main section'))[0]?.children || [];
          const firstKpiRect = kpiCards[0]?.getBoundingClientRect();
          const kpiNumber = kpiCards[0]?.querySelector('.tabular-nums-clean');
          const kpiNumStyle = kpiNumber ? getComputedStyle(kpiNumber) : null;

          // Check Add Game CTA contrast and cursor
          const addBtn = Array.from(document.querySelectorAll('header button')).find((b) =>
            (b.getAttribute('aria-label') || '').includes('Add Game')
          );
          const addStyle = addBtn ? getComputedStyle(addBtn) : null;

          // Check nav dock geometry
          const visibleNav = Array.from(document.querySelectorAll('nav')).find(
            (n) => getComputedStyle(n).display !== 'none'
          );
          const navRect = visibleNav?.getBoundingClientRect();
          const navButtons = visibleNav ? Array.from(visibleNav.querySelectorAll('button')) : [];
          const navHeights = navButtons.map((b) => Math.round(b.getBoundingClientRect().height));
          const navCursors = navButtons.map((b) => getComputedStyle(b).cursor);

          // Check header button overlaps (visible buttons only)
          const headerButtons = Array.from(header.querySelectorAll('button')).filter(
            (b) => b.offsetParent !== null
          );
          const headerMinBtnHeight = Math.min(
            ...headerButtons.map((b) => Math.round(b.getBoundingClientRect().height))
          );
          const headerLogoRect = header.firstElementChild?.getBoundingClientRect();
          const rightClusterRect = header.lastElementChild?.getBoundingClientRect();
          const headerOverlap =
            headerLogoRect && rightClusterRect && headerLogoRect !== rightClusterRect
              ? headerLogoRect.right > rightClusterRect.left + 1
              : false;

          return {
            docOverflow,
            headerHeight: Math.round(headerRect.height),
            headerMinBtnHeight,
            headerOverlap,
            mainWidth: Math.round(mainRect.width),
            h1Size: h1Style?.fontSize,
            h1Weight: h1Style?.fontWeight,
            kpiTop: firstKpiRect ? Math.round(firstKpiRect.top) : null,
            kpiHeight: firstKpiRect ? Math.round(firstKpiRect.height) : null,
            kpiNumSize: kpiNumStyle?.fontSize,
            addColor: addStyle?.color,
            addBg: addStyle?.backgroundColor,
            addCursor: addStyle?.cursor,
            navTop: navRect ? Math.round(navRect.top) : null,
            navLeft: navRect ? Math.round(navRect.left) : null,
            navRight: navRect ? Math.round(navRect.right) : null,
            navHeight: navRect ? Math.round(navRect.height) : null,
            navHeights,
            navCursors,
            viewportWidth: window.innerWidth,
          };
        });

        const tag = `[${theme} ${width}px]`;
        assert(!metrics.docOverflow, `${tag} zero horizontal overflow`);
        assert(!metrics.headerOverlap, `${tag} no header logo/controls collision`);
        assert(metrics.addColor === 'rgb(17, 17, 17)', `${tag} Coral CTA uses #111111 ink`);
        assert(metrics.addCursor === 'pointer', `${tag} Coral CTA uses pointer cursor`);
        assert(metrics.h1Size === '20px' && metrics.h1Weight === '600', `${tag} h1 is 20px/600`);
        assert(
          metrics.navCursors.every((c) => c === 'pointer'),
          `${tag} nav tabs use pointer cursor`
        );

        if (width >= 1024) {
          assert(metrics.headerHeight === 82, `${tag} desktop header is 82px (got ${metrics.headerHeight})`);
          assert(metrics.mainWidth <= 1200, `${tag} main container <= 1200px`);
          assert(metrics.navHeight === 50, `${tag} desktop pill dock is 50px (got ${metrics.navHeight})`);
          assert(
            metrics.navHeights.every((h) => h === 40),
            `${tag} desktop nav tabs are 40px (got ${metrics.navHeights})`
          );
          const dockCenter = (metrics.navLeft + metrics.navRight) / 2;
          assert(
            Math.abs(dockCenter - width / 2) <= 4,
            `${tag} desktop pill dock centered (diff=${Math.abs(dockCenter - width / 2)})`
          );
          assert(
            metrics.kpiTop !== null && Math.abs(metrics.kpiTop - 128) <= 2,
            `${tag} Overview KPI row starts at y=128 (got ${metrics.kpiTop})`
          );
          assert(
            metrics.kpiHeight !== null && metrics.kpiHeight >= 156,
            `${tag} Overview KPI min-height >= 156 (got ${metrics.kpiHeight})`
          );
          assert(metrics.kpiNumSize === '30px', `${tag} desktop KPI figure is 30px (got ${metrics.kpiNumSize})`);
        } else {
          assert(metrics.headerHeight === 76, `${tag} mobile header is 76px (got ${metrics.headerHeight})`);
          assert(
            metrics.headerMinBtnHeight >= 44,
            `${tag} mobile header controls >= 44px (got ${metrics.headerMinBtnHeight})`
          );
          assert(
            metrics.navLeft >= 0 && metrics.navRight <= width,
            `${tag} mobile bottom dock fits within viewport`
          );
          assert(
            metrics.navHeights.every((h) => h >= 44),
            `${tag} mobile dock tabs >= 44px`
          );
          assert(
            metrics.kpiNumSize === '24px',
            `${tag} mobile KPI figure is 24px (got ${metrics.kpiNumSize})`
          );
        }

        // Check Insights KPI y=128 on desktop
        if (width === 1440) {
          await page.locator('nav:visible').getByRole('button', { name: 'Insights' }).click();
          await page.getByRole('heading', { name: 'Insights' }).waitFor();
          const ins = await page.evaluate(() => {
            const firstKpi = document.querySelector('main div.grid > div');
            const sw = document.querySelector('button[role="switch"]');
            return {
              kpiTop: firstKpi ? Math.round(firstKpi.getBoundingClientRect().top) : null,
              kpiHeight: firstKpi ? Math.round(firstKpi.getBoundingClientRect().height) : null,
              switchHeight: sw ? Math.round(sw.getBoundingClientRect().height) : null,
            };
          });
          assert(
            ins.kpiTop !== null && Math.abs(ins.kpiTop - 128) <= 2,
            `${tag} Insights KPI row starts at y=128 (got ${ins.kpiTop})`
          );
          assert(ins.kpiHeight >= 156, `${tag} Insights KPI min-height >= 156`);
          assert(ins.switchHeight === 40, `${tag} Insights desktop switch is 40px (got ${ins.switchHeight})`);
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. Keyboard Accessibility, Table Semantics & Dialog Focus Trap/Restore
    // ------------------------------------------------------------------
    console.log('Running keyboard accessibility & semantics checks...');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('nav:visible').getByRole('button', { name: 'Library' }).click();
    await page.getByRole('heading', { name: 'Library' }).waitFor();

    const a11yChecks = await page.evaluate(() => {
      const activeNav = document.querySelector('nav:not(.lg\\:hidden) button[aria-current="page"]');
      const eye = document.querySelector('header button[aria-pressed]');
      const table = document.querySelector('table');
      const caption = table?.querySelector('caption');
      const roleButtonTrs = table ? table.querySelectorAll('tr[role="button"]').length : -1;
      const rowHeaderButtons = table ? table.querySelectorAll('tbody th[scope="row"] button').length : 0;
      const ratingBadge = Array.from(document.querySelectorAll('table span')).find(
        (s) => s.textContent?.trim() === 'S'
      );
      return {
        hasAriaCurrent: activeNav?.textContent?.trim() === 'Library',
        hasEyeAriaPressed: Boolean(eye),
        hasCaption: Boolean(caption),
        roleButtonTrs,
        rowHeaderButtons,
        ratingInk: ratingBadge ? getComputedStyle(ratingBadge).color : null,
      };
    });
    assert(a11yChecks.hasAriaCurrent, 'Active nav tab has aria-current="page"');
    assert(a11yChecks.hasEyeAriaPressed, 'Eye toggle has aria-pressed');
    assert(a11yChecks.hasCaption, 'Library table has <caption>');
    assert(a11yChecks.roleButtonTrs === 0, 'Library table has zero <tr role="button">');
    assert(a11yChecks.rowHeaderButtons >= 1, 'Library rows use real <button> inside <th scope="row">');
    assert(a11yChecks.ratingInk === 'rgb(17, 17, 17)', 'Bright rating pill uses #111111 ink');

    // Open Edit Game via keyboard Enter on <th scope="row"><button>
    const firstRowBtn = page.locator('table tbody th[scope="row"] button').first();
    await firstRowBtn.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog', { name: 'Edit Game' }).waitFor();

    // Verify Escape dismisses and restores focus to row button
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    const restoredToRow = await page.evaluate(
      () => document.activeElement?.closest('th[scope="row"]') !== null
    );
    assert(restoredToRow, 'GameFormModal restores focus to trigger button on Escape');

    // Verify Tab trap inside Add Game dialog
    const addBtn = page.getByRole('button', { name: 'Add Game' });
    await addBtn.click();
    await page.getByRole('dialog', { name: 'Add Game' }).waitFor();
    for (let i = 0; i < 15; i += 1) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="dialog"]'))
      );
      if (!inside) {
        assert(false, `Focus escaped Add Game dialog on Tab #${i + 1}`);
        break;
      }
    }
    passed += 1;
    await page.keyboard.press('Escape');

    // ------------------------------------------------------------------
    // 3. Refresh, Tab Restoration & Clean Base URL
    // ------------------------------------------------------------------
    console.log('Running refresh & tab restoration checks...');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Library' }).waitFor();
    const urlInfo = await page.evaluate(() => ({
      hash: window.location.hash,
      search: window.location.search,
      activeTab: document.querySelector('nav button[aria-current="page"]')?.textContent?.trim(),
    }));
    assert(urlInfo.hash === '' && urlInfo.search === '', 'URL remains clean after refresh');
    assert(urlInfo.activeTab === 'Library', 'Last selected tab (Library) restored after refresh');

    // ------------------------------------------------------------------
    // 4. Hardened BYO-LLM AI Sync (invalid/stale/duplicate rejection + valid merge)
    // ------------------------------------------------------------------
    console.log('Running hardened AI Sync checks...');
    await page.locator('nav:visible').getByRole('button', { name: 'Overview' }).click();
    await page.getByRole('button', { name: 'Sync JSON' }).click();
    const aiDialog = page.getByRole('dialog', { name: 'AI Sync (Prompt & Merge)' });
    await aiDialog.waitFor();
    const promptText = await aiDialog.locator('pre').textContent();
    const datasetMatch = promptText?.match(/datasetId: "([^"]+)"/);
    const revMatch = promptText?.match(/baseRevision: (\d+)/);
    const exportMatch = promptText?.match(/exportId: "([^"]+)"/);
    const sessionMatch = promptText?.match(/sessionId: "([^"]+)"/);
    assert(
      Boolean(datasetMatch && revMatch && exportMatch && sessionMatch),
      'AI Sync Step 1 shows export identity including sessionId'
    );
    assert(
      Boolean(promptText?.includes('minimized')),
      'AI Sync Step 1 states minimized export omitting financial/store fields'
    );

    await aiDialog.getByRole('tab', { name: /Import & Review/i }).click();
    const textarea = aiDialog.locator('#ai-sync-json-input');

    // Stale revision rejected
    await textarea.fill(
      JSON.stringify({
        aiSync: {
          contractVersion: 1,
          datasetId: datasetMatch[1],
          baseRevision: Number(revMatch[1]) + 9,
          exportId: exportMatch[1],
          sessionId: sessionMatch[1],
        },
        games: [],
      })
    );
    await aiDialog.getByRole('button', { name: 'Analyze JSON' }).click();
    assert(
      (await aiDialog.getByRole('alert').textContent())?.includes('Stale AI Sync revision'),
      'AI Sync rejects stale baseRevision'
    );

    // Wrong datasetId rejected
    await textarea.fill(
      JSON.stringify({
        aiSync: {
          contractVersion: 1,
          datasetId: 'ds_wrong',
          baseRevision: Number(revMatch[1]),
          exportId: exportMatch[1],
          sessionId: sessionMatch[1],
        },
        games: [],
      })
    );
    await aiDialog.getByRole('button', { name: 'Analyze JSON' }).click();
    assert(
      (await aiDialog.getByRole('alert').textContent())?.includes('dataset ID'),
      'AI Sync rejects mismatched datasetId'
    );

    // Wrong sessionId rejected
    await textarea.fill(
      JSON.stringify({
        aiSync: {
          contractVersion: 1,
          datasetId: datasetMatch[1],
          baseRevision: Number(revMatch[1]),
          exportId: exportMatch[1],
          sessionId: 'sess_wrong',
        },
        games: [],
      })
    );
    await aiDialog.getByRole('button', { name: 'Analyze JSON' }).click();
    assert(
      (await aiDialog.getByRole('alert').textContent())?.includes('session ID'),
      'AI Sync rejects mismatched sessionId'
    );

    // Duplicate ID rejected
    await textarea.fill(
      JSON.stringify({
        aiSync: {
          contractVersion: 1,
          datasetId: datasetMatch[1],
          baseRevision: Number(revMatch[1]),
          exportId: exportMatch[1],
          sessionId: sessionMatch[1],
        },
        games: [
          { id: 'gm_003', name: 'Alan Wake 2' },
          { id: 'gm_003', name: 'Alan Wake 2' },
        ],
      })
    );
    await aiDialog.getByRole('button', { name: 'Analyze JSON' }).click();
    assert(
      (await aiDialog.getByRole('alert').textContent())?.includes('Duplicate game id'),
      'AI Sync rejects duplicate game IDs'
    );

    // Valid blank-only fill + blocked boughtPrice mutation + novel tag approval
    await textarea.fill(
      JSON.stringify({
        aiSync: {
          contractVersion: 1,
          datasetId: datasetMatch[1],
          baseRevision: Number(revMatch[1]),
          exportId: exportMatch[1],
          sessionId: sessionMatch[1],
        },
        games: [
          {
            id: 'gm_001',
            name: "Baldur's Gate 3",
            backlogStatus: 'Playing',
            myRating: 'S — Best',
            boughtPrice: 1,
            playPriority: 'P1 — Must Play',
            gameplayExperience: 'Epic Adventure',
            category: ['RPG', 'Narrative'],
            gameStore: 'Steam',
            addedAt: '2026-11-10',
          },
          {
            id: 'gm_002',
            name: 'Stardew Valley',
            backlogStatus: 'Playing',
            myRating: 'A — Great',
            boughtPrice: 115999,
            playPriority: 'P2 — High',
            gameplayExperience: 'Relaxing & Cozy',
            category: ['Co-op', 'Sim'],
            gameStore: 'Nintendo Store',
            addedAt: '2026-10-04',
          },
          {
            id: 'gm_003',
            name: 'Alan Wake 2',
            backlogStatus: 'Not Started',
            myRating: 'N/A — Not Started',
            boughtPrice: 569000,
            playPriority: 'P1 — Must Play',
            gameplayExperience: 'Mind-Bending Horror',
            category: ['Horror'],
            gameStore: 'EGS',
            addedAt: '2026-12-24',
          },
          {
            id: 'gm_004',
            name: 'Wallpaper Engine',
            backlogStatus: 'N/A — Software',
            myRating: 'N/A — Software',
            boughtPrice: 45999,
            playPriority: 'N/A — Software',
            gameplayExperience: '',
            category: [],
            gameStore: 'Steam',
            addedAt: '2026-09-01',
          },
        ],
      })
    );
    await aiDialog.getByRole('button', { name: 'Analyze JSON' }).click();
    await aiDialog.getByText('Auto-Rejected').waitFor();
    assert(
      (await aiDialog.textContent())?.includes('boughtPrice'),
      'AI Sync blocks attempted boughtPrice mutation'
    );
    await aiDialog.getByRole('button', { name: 'Mind-Bending Horror' }).click();
    await aiDialog.getByRole('button', { name: /Apply 1 Approved Fills/i }).click();
    await page.getByText('Approved AI Sync fills applied.').waitFor();

    // Verify Close / Switch retains working copy safely on Welcome
    await page.getByRole('button', { name: /Local draft/i }).click();
    await page.getByRole('menuitem', { name: 'Close / Switch file' }).click();
    const safeClose = page.getByRole('dialog', { name: 'Save before switching?' });
    await safeClose.waitFor();
    await safeClose.getByRole('button', { name: 'Keep copy & switch' }).click();
    await page.getByText('Saved working copy available').waitFor();
    assert(true, 'Close / Switch retains working copy and shows Resume card on Welcome');

    assert(errors.length === 0, `Zero console/page errors in main session (${errors.join('; ')})`);
    assert(
      (await getCspViolations(page)).length === 0,
      `Zero CSP violations in main session (${(await getCspViolations(page)).join('; ')})`
    );
    await ctx.close();

    // ------------------------------------------------------------------
    // 5. Same-Browser Legacy Upgrade Migration & Sibling Storage Isolation
    // ------------------------------------------------------------------
    console.log('Running same-browser legacy migration & sibling isolation checks...');
    const migCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const migPage = await migCtx.newPage();
    const migErrors = attachErrorCollectors(migPage);
    await migPage.addInitScript(() => {
      if (localStorage.getItem('__seeded__')) return;
      localStorage.setItem('__seeded__', '1');
      localStorage.setItem('finans:data', '{"balance":500000}');
      localStorage.setItem('otherapp:prefs', '{"mode":"compact"}');
      localStorage.setItem('gimme:theme', 'dark');
      localStorage.setItem(
        'gimme:draftData',
        JSON.stringify({
          schemaVersion: 1,
          exportedAt: '2026-10-01T00:00:00Z',
          settings: { currency: 'IDR' },
          vocabularies: { stores: ['N/A', 'Steam'], experiences: [], categories: [] },
          games: [
            {
              id: 'gm_legacy_1',
              name: 'Legacy Migrated Game',
              backlogStatus: 'Not Started',
              myRating: 'N/A — Not Started',
              boughtPrice: 120000,
              playPriority: 'S — Must Play',
              gameplayExperience: '',
              category: [],
              gameStore: 'Steam',
              addedAt: '2026-10-01',
              updatedAt: '2026-10-01',
            },
          ],
        })
      );
      localStorage.setItem('gimme:draftFileName', 'old-gimme.json');
    });
    await migPage.goto(url, { waitUntil: 'networkidle' });
    await migPage.getByText('Legacy Migrated Game').waitFor();

    const migState = await migPage.evaluate(async () => {
      const darkApplied = document.documentElement.classList.contains('dark');
      const siblingFinans = localStorage.getItem('finans:data');
      const siblingOther = localStorage.getItem('otherapp:prefs');
      const originalLegacy = localStorage.getItem('gimme:draftData');
      const idbCheck = await new Promise((resolve) => {
        const req = indexedDB.open('gimerra-working-copy', 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('records', 'readonly');
          const store = tx.objectStore('records');
          let active = null;
          let backup = null;
          store.get('active').onsuccess = (e) => (active = e.target.result);
          store.get('legacy-migration-backup').onsuccess = (e) => (backup = e.target.result);
          tx.oncomplete = () => {
            db.close();
            resolve({ active, backup });
          };
        };
      });
      return { darkApplied, siblingFinans, siblingOther, originalLegacy, idbCheck };
    });

    assert(migState.darkApplied, 'Legacy gimme:theme=dark migrated before mount');
    assert(migState.siblingFinans === '{"balance":500000}', 'Sibling finans:data untouched');
    assert(migState.siblingOther === '{"mode":"compact"}', 'Sibling otherapp:prefs untouched');
    assert(Boolean(migState.originalLegacy), 'Original gimme:draftData NOT auto-deleted');
    assert(
      migState.idbCheck.active?.data?.games?.[0]?.playPriority === 'P1 — Must Play',
      'Legacy priority S — Must Play normalized to P1 — Must Play in IDB'
    );
    assert(
      Boolean(migState.idbCheck.backup?.rawText && migState.idbCheck.backup?.migratedAt),
      'Verified legacy-migration-backup record exists in IndexedDB'
    );
    assert(migErrors.length === 0, `Zero console/page errors during migration`);
    await migCtx.close();

    // ------------------------------------------------------------------
    // 6. Invalid JSON & Future Schema Recovery
    // ------------------------------------------------------------------
    console.log('Running invalid JSON & unsupported version recovery checks...');
    for (const [label, raw] of [
      ['corrupted JSON', '{"schemaVersion":1,"games":[{"broken"'],
      ['unsupported schemaVersion 99', '{"schemaVersion":99,"games":[],"vocabularies":{}}'],
    ]) {
      const recCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const recPage = await recCtx.newPage();
      attachErrorCollectors(recPage);
      await recPage.addInitScript((payload) => {
        localStorage.setItem('gimerra:draftData', payload);
        localStorage.setItem('gimerra:draftFileName', 'broken.json');
      }, raw);
      await recPage.goto(url, { waitUntil: 'networkidle' });
      await recPage.getByText('Preserved recovery document').waitFor();
      const keptRaw = await recPage.evaluate(() => localStorage.getItem('gimerra:draftData'));
      assert(keptRaw === raw, `Recovery preserves ${label} verbatim without overwriting`);
      await recCtx.close();
    }

    // ------------------------------------------------------------------
    // 7. Hardened Direct-File Saving (denied permission, failed reread, conflict)
    // ------------------------------------------------------------------
    console.log('Running hardened direct-file save checks...');
    const fsaCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const fsaPage = await fsaCtx.newPage();
    attachErrorCollectors(fsaPage);
    await fsaPage.addInitScript(() => {
      const initialDoc = {
        schemaVersion: 1,
        datasetId: 'ds_fsa_mock',
        revision: 1,
        exportedAt: '2026-12-26T00:00:00Z',
        settings: { currency: 'IDR' },
        vocabularies: { stores: ['N/A', 'Steam'], experiences: [], categories: [] },
        games: [
          {
            id: 'gm_fsa_1',
            name: 'Mock Disk Game',
            backlogStatus: 'Playing',
            myRating: 'A — Great',
            boughtPrice: 100000,
            playPriority: 'P1 — Must Play',
            gameplayExperience: '',
            category: [],
            gameStore: 'Steam',
            addedAt: '2026-12-01',
            updatedAt: '2026-12-01',
          },
        ],
      };
      window.__MOCK_FSA__ = {
        content: JSON.stringify(initialDoc, null, 2) + '\n',
        lastModified: 1000,
        permission: 'granted',
        failReadOnNext: false,
      };
      const mockHandle = {
        name: 'mock-library.json',
        async queryPermission() {
          return window.__MOCK_FSA__.permission;
        },
        async requestPermission() {
          return window.__MOCK_FSA__.permission;
        },
        async getFile() {
          if (window.__MOCK_FSA__.failReadOnNext) {
            window.__MOCK_FSA__.failReadOnNext = false;
            throw new Error('Simulated disk reread failure');
          }
          const text = window.__MOCK_FSA__.content;
          const bytes = new TextEncoder().encode(text);
          return {
            name: 'mock-library.json',
            size: bytes.byteLength,
            lastModified: window.__MOCK_FSA__.lastModified,
            async arrayBuffer() {
              return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            },
            async text() {
              return text;
            },
          };
        },
        async createWritable() {
          let buf = '';
          return {
            async write(chunk) {
              buf = chunk;
            },
            async close() {
              window.__MOCK_FSA__.content = buf;
              window.__MOCK_FSA__.lastModified += 100;
            },
            async abort() {
              buf = '';
            },
          };
        },
      };
      window.showOpenFilePicker = async () => [mockHandle];
      window.showSaveFilePicker = async () => mockHandle;
    });
    await fsaPage.goto(url, { waitUntil: 'networkidle' });
    await fsaPage.getByRole('button', { name: 'Open gimerra-data.json' }).click();
    await fsaPage.getByText('Mock Disk Game').waitFor();

    // Failed baseline reread -> fails closed, status becomes Unsaved
    await fsaPage.evaluate(() => {
      window.__MOCK_FSA__.failReadOnNext = true;
    });
    await fsaPage.getByRole('button', { name: 'Add Game' }).click();
    await fsaPage.locator('#game-form-name').fill('Trigger Read Error');
    await fsaPage.getByRole('dialog', { name: 'Add Game' }).getByRole('button', { name: 'Add Game' }).click();
    await fsaPage.getByText(/unable to verify the current disk file baseline/i).waitFor();
    assert(true, 'Direct-file save fails closed on baseline reread failure');

    // External conflict detected
    await fsaPage.evaluate(() => {
      window.__MOCK_FSA__.content = '{"external":true}\n';
      window.__MOCK_FSA__.lastModified += 500;
    });
    await fsaPage.getByRole('button', { name: 'Add Game' }).click();
    await fsaPage.locator('#game-form-name').fill('Trigger Conflict');
    await fsaPage.getByRole('dialog', { name: 'Add Game' }).getByRole('button', { name: 'Add Game' }).click();
    await fsaPage.getByText('External file conflict detected').waitFor();
    assert(true, 'External disk modification triggers Conflict banner');

    // Denied permission -> truthful Unsaved + permission banner
    await fsaPage.evaluate(() => {
      window.__MOCK_FSA__.permission = 'denied';
    });
    await fsaPage.getByRole('button', { name: 'Overwrite with my copy' }).click();
    await fsaPage.getByText('Disk write permission required').waitFor();
    assert(true, 'Denied disk permission displays truthful permission banner');

    await fsaCtx.close();

    // ------------------------------------------------------------------
    // 8. Two-Tab Stale-Close & Fail-Closed Stale Replacement / Discard
    // ------------------------------------------------------------------
    console.log('Running two-tab stale-close & single-tab delayed Resume checks...');
    const readIdbState = async (p) =>
      p.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open('gimerra-working-copy', 1);
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
              const db = req.result;
              const tx = db.transaction('records', 'readonly');
              const s = tx.objectStore('records');
              const out = { active: null, previous: null };
              s.get('active').onsuccess = (e) => {
                const r = e.target.result;
                out.active = r
                  ? { version: r.version, revision: r.data.revision, games: r.data.games.length }
                  : null;
              };
              s.get('previous').onsuccess = (e) => {
                const r = e.target.result;
                out.previous = r
                  ? { version: r.version, revision: r.data.revision, games: r.data.games.length }
                  : null;
              };
              tx.oncomplete = () => {
                db.close();
                resolve(out);
              };
            };
          })
      );

    const tabCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tabA = await tabCtx.newPage();
    attachErrorCollectors(tabA);
    await tabA.goto(url, { waitUntil: 'networkidle' });
    await tabA.getByRole('button', { name: 'Load example library' }).click();
    await tabA.getByRole('heading', { name: 'Overview' }).waitFor();
    await tabA.waitForTimeout(250);

    const tabB = await tabCtx.newPage();
    attachErrorCollectors(tabB);
    await tabB.goto(url, { waitUntil: 'networkidle' });
    await tabB.getByRole('heading', { name: 'Overview' }).waitFor();
    await tabB.waitForTimeout(150);

    // Tab A adds a 5th game
    await tabA.getByRole('button', { name: 'Add Game' }).click();
    await tabA.locator('#game-form-name').fill('Hades II');
    await tabA.getByRole('dialog').getByRole('button', { name: 'Add Game' }).click();
    await tabA.waitForTimeout(350);
    const idbBeforeB = await readIdbState(tabA);
    assert(idbBeforeB.active?.games === 5, 'Tab A durably persisted 5-game revision');

    // Stale Tab B selects Close / Switch file -> Keep copy & switch
    await tabB.locator('header button[aria-label*="example-gimerra-data.json"]').click();
    await tabB.getByRole('menuitem', { name: 'Close / Switch file' }).click();
    await tabB.getByRole('button', { name: /Resume session/i }).waitFor();
    await tabB.waitForTimeout(350);
    const idbAfterStaleB = await readIdbState(tabB);
    assert(
      idbAfterStaleB.active?.games === 5 && idbAfterStaleB.active?.version === idbBeforeB.active?.version,
      'Stale Tab B Close/Switch does NOT roll back or mutate Tab A active IDB copy'
    );

    // Stale Tab B attempting explicit replacement (Load example) MUST fail closed with conflict
    await tabB.getByRole('button', { name: 'Load example library' }).click();
    await tabB.getByText('Working copy changed in another tab').waitFor();
    const idbAfterStaleReplace = await readIdbState(tabB);
    assert(
      idbAfterStaleReplace.active?.games === 5,
      'Stale Tab B replacement fails closed and preserves Tab A 5-game active copy'
    );

    // Stale Tab B attempting Discard local copy MUST fail closed with conflict
    await tabB.getByRole('button', { name: /Discard local copy/i }).click();
    await tabB.getByRole('button', { name: /Confirm discard/i }).click();
    await tabB.waitForTimeout(250);
    const idbAfterStaleDiscard = await readIdbState(tabB);
    assert(
      idbAfterStaleDiscard.active?.games === 5,
      'Stale Tab B discard fails closed and preserves Tab A 5-game active copy'
    );
    await tabCtx.close();

    // ------------------------------------------------------------------
    // 9. Single-Tab Delayed Resume (Zero False Conflict) & Non-Stale Replace
    // ------------------------------------------------------------------
    const singleCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const singlePage = await singleCtx.newPage();
    const singleErrors = attachErrorCollectors(singlePage);
    await singlePage.goto(url, { waitUntil: 'networkidle' });
    await singlePage.getByRole('button', { name: 'Load example library' }).click();
    await singlePage.getByRole('heading', { name: 'Overview' }).waitFor();
    await singlePage.waitForTimeout(250);
    const beforeSwitch = await readIdbState(singlePage);

    await singlePage.locator('header button[aria-label*="example-gimerra-data.json"]').click();
    await singlePage.getByRole('menuitem', { name: 'Close / Switch file' }).click();
    await singlePage.getByRole('button', { name: /Resume session/i }).waitFor();
    await singlePage.waitForTimeout(450);
    await singlePage.getByRole('button', { name: /Resume session/i }).click();
    await singlePage.getByRole('heading', { name: 'Overview' }).waitFor();
    await singlePage.waitForTimeout(300);

    const singleAlerts = await singlePage.locator('[role="alert"]').count();
    const singleStatus = await singlePage
      .locator('header button[aria-label*="example-gimerra-data.json"]')
      .getAttribute('aria-label');
    const afterResume = await readIdbState(singlePage);
    assert(singleAlerts === 0, 'Single-tab delayed Resume produces zero conflict alerts');
    assert(
      singleStatus?.startsWith('Local draft'),
      `Single-tab delayed Resume preserves Local draft status (got: ${singleStatus})`
    );
    assert(
      afterResume.active?.version === beforeSwitch.active?.version &&
        afterResume.active?.revision === beforeSwitch.active?.revision,
      'Single-tab Close/Switch + Resume does not bump IDB version or revision'
    );

    // Non-stale explicit replacement succeeds and preserves previous copy
    await singlePage.getByRole('button', { name: 'Add Game' }).click();
    await singlePage.locator('#game-form-name').fill('Before Replace');
    await singlePage.getByRole('dialog').getByRole('button', { name: 'Add Game' }).click();
    await singlePage.waitForTimeout(250);
    await singlePage.locator('header button[aria-label*="example-gimerra-data.json"]').click();
    await singlePage.getByRole('menuitem', { name: 'Close / Switch file' }).click();
    const singleSafeClose = singlePage.getByRole('dialog', { name: 'Save before switching?' });
    await singleSafeClose.waitFor();
    await singleSafeClose.getByRole('button', { name: 'Cancel' }).last().click();
    assert(
      (await singlePage.getByRole('heading', { name: 'Overview' }).isVisible()) &&
        (await readIdbState(singlePage)).active?.games === 5,
      'Canceling switch gate leaves active library untouched'
    );
    await singlePage.locator('header button[aria-label*="example-gimerra-data.json"]').click();
    await singlePage.getByRole('menuitem', { name: 'Close / Switch file' }).click();
    await singleSafeClose.waitFor();
    await singleSafeClose.getByRole('button', { name: 'Keep copy & switch' }).click();
    await singlePage.getByRole('button', { name: 'Load example library' }).click();
    await singlePage.getByRole('heading', { name: 'Overview' }).waitFor();
    await singlePage.waitForTimeout(250);
    const afterReplace = await readIdbState(singlePage);
    assert(
      afterReplace.active?.games === 4 && afterReplace.previous?.games === 5,
      'Non-stale replacement switches active to 4 games and preserves 5-game previous copy'
    );
    assert(singleErrors.length === 0, 'Zero errors in single-tab Resume/replace flow');
    await singleCtx.close();

    // ------------------------------------------------------------------
    // 10. Delayed Older Disk Completion & Interrupted Save
    // ------------------------------------------------------------------
    console.log('Running delayed disk-save completion & non-empty Create checks...');
    const raceCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const racePage = await raceCtx.newPage();
    attachErrorCollectors(racePage);
    await racePage.addInitScript(() => {
      const initialDoc = {
        schemaVersion: 1,
        datasetId: 'ds_race_mock',
        revision: 1,
        exportedAt: '2026-12-26T00:00:00Z',
        settings: { currency: 'IDR' },
        vocabularies: { stores: ['N/A', 'Steam'], experiences: [], categories: [] },
        games: [
          {
            id: 'gm_r1',
            name: 'Race Base',
            backlogStatus: 'Playing',
            myRating: 'A — Great',
            boughtPrice: 50000,
            playPriority: 'P1 — Must Play',
            gameplayExperience: '',
            category: [],
            gameStore: 'Steam',
            addedAt: '2026-12-01',
            updatedAt: '2026-12-01',
          },
        ],
      };
      window.__RACE_FSA__ = {
        content: JSON.stringify(initialDoc, null, 2) + '\n',
        lastModified: 1000,
        delayNextCloseMs: 0,
        releaseClose: null,
        writeCount: 0,
      };
      const mockHandle = {
        name: 'race.json',
        async queryPermission() {
          return 'granted';
        },
        async requestPermission() {
          return 'granted';
        },
        async getFile() {
          const text = window.__RACE_FSA__.content;
          const bytes = new TextEncoder().encode(text);
          return {
            name: 'race.json',
            size: bytes.byteLength,
            lastModified: window.__RACE_FSA__.lastModified,
            async arrayBuffer() {
              return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            },
            async text() {
              return text;
            },
          };
        },
        async createWritable() {
          let buf = '';
          return {
            async write(chunk) {
              buf = chunk;
            },
            async close() {
              window.__RACE_FSA__.writeCount += 1;
              if (window.__RACE_FSA__.delayNextCloseMs > 0) {
                window.__RACE_FSA__.delayNextCloseMs = 0;
                await new Promise((resolve) => {
                  window.__RACE_FSA__.releaseClose = resolve;
                });
              }
              window.__RACE_FSA__.content = buf;
              window.__RACE_FSA__.lastModified += 100;
            },
            async abort() {
              buf = '';
            },
          };
        },
      };
      const nonEmptyNewHandle = {
        ...mockHandle,
        name: 'existing-nonempty.json',
      };
      window.showOpenFilePicker = async () => [mockHandle];
      window.showSaveFilePicker = async () => nonEmptyNewHandle;
    });

    await racePage.goto(url, { waitUntil: 'networkidle' });
    // Create New against non-empty file MUST refuse without overwriting
    await racePage.getByRole('button', { name: 'Create new file' }).click();
    await racePage.getByText(/already contains data/i).waitFor();
    assert(true, 'Create new file refuses to overwrite a non-empty target');

    // Open race.json, stall first save close, add second game, then release first save
    await racePage.getByRole('button', { name: 'Open gimerra-data.json' }).click();
    await racePage.getByText('Race Base').waitFor();
    await racePage.evaluate(() => {
      window.__RACE_FSA__.delayNextCloseMs = 1;
    });
    await racePage.getByRole('button', { name: 'Add Game' }).click();
    await racePage.locator('#game-form-name').fill('First Slow Edit');
    await racePage.getByRole('dialog').getByRole('button', { name: 'Add Game' }).click();
    // Wait until the first close is actually suspended in-flight (CSP-safe loop; no waitForFunction eval)
    let suspended = false;
    for (let i = 0; i < 60; i += 1) {
      suspended = await racePage.evaluate(() => Boolean(window.__RACE_FSA__.releaseClose));
      if (suspended) break;
      await racePage.waitForTimeout(50);
    }
    assert(suspended, 'First disk save write entered suspended in-flight state');

    // Add second edit while first save is still in-flight
    await racePage.getByRole('button', { name: 'Add Game' }).click();
    await racePage.locator('#game-form-name').fill('Second Newer Edit');
    await racePage.getByRole('dialog').getByRole('button', { name: 'Add Game' }).click();
    await racePage.waitForTimeout(150);

    // Release older first close
    await racePage.evaluate(() => {
      window.__RACE_FSA__.releaseClose?.();
      window.__RACE_FSA__.releaseClose = null;
    });
    await racePage.waitForTimeout(600);

    const raceIdb = await readIdbState(racePage);
    const raceDisk = await racePage.evaluate(() => JSON.parse(window.__RACE_FSA__.content));
    const raceStatus = await racePage
      .locator('header button[aria-label*="race.json"]')
      .getAttribute('aria-label');
    assert(
      raceIdb.active?.games === 3 && raceDisk.games.length === 3,
      'Delayed older disk save does NOT roll back newer 3-game IDB or disk state'
    );
    assert(
      raceStatus?.startsWith('Saved to disk'),
      `Final status is Saved to disk after newer edit commits (got: ${raceStatus})`
    );
    await raceCtx.close();

    // ------------------------------------------------------------------
    // 11. Blocked IndexedDB Shows Recoverable UI (Never Infinite Loading)
    // ------------------------------------------------------------------
    console.log('Running blocked IndexedDB recovery check...');
    const blockedCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const blockedPage = await blockedCtx.newPage();
    attachErrorCollectors(blockedPage);
    await blockedPage.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        configurable: true,
        get() {
          throw new Error('Blocked by privacy settings');
        },
      });
    });
    await blockedPage.goto(url, { waitUntil: 'networkidle' });
    await blockedPage.getByRole('button', { name: 'Load example library' }).waitFor();
    await blockedPage.getByText(/Browser storage is blocked|unavailable/i).first().waitFor();
    assert(true, 'Blocked IndexedDB renders recoverable Welcome UI instead of infinite loading');

    // Malformed UTF-8 import rejected cleanly
    const [chooser] = await Promise.all([
      blockedPage.waitForEvent('filechooser'),
      blockedPage.getByRole('button', { name: 'Import JSON copy' }).click(),
    ]);
    await chooser.setFiles({
      name: 'bad-utf8.json',
      mimeType: 'application/json',
      buffer: Buffer.from([0x7b, 0xff, 0xfe, 0x7d]),
    });
    await blockedPage.getByText(/Invalid UTF-8/i).waitFor();
    assert(true, 'Malformed UTF-8 JSON import is rejected cleanly');
    await blockedCtx.close();
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`\n[BROWSER-REGRESSION] Passed: ${passed}, Failed: ${failed}`);
  if (failed > 0) {
    console.error('Failures:\n' + failures.map((f) => `  - ${f}`).join('\n'));
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('[BROWSER-REGRESSION] Fatal error:', err);
  process.exit(1);
});
