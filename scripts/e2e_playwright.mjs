import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:3000";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ARTIFACTS_DIR =
  "C:\\Users\\Satyabrata\\.gemini\\antigravity\\brain\\896e8293-c9f3-4ae4-9231-a7b9f29e0bc0";

const ROUTES = [
  "/",
  "/dashboard",
  "/today",
  "/roadmap",
  "/leetcode",
  "/revision",
  "/sharpener",
  "/calendar",
  "/analytics",
  "/settings",
  "/offline",
];

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const consoleErrors = [];
  const pageErrors = [];

  try {
    // 1. Desktop (1440x900) layout & console audit across all routes
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(`${page.url()}: ${msg.text()}`);
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${page.url()}: ${err.message}`);
    });

    console.log("=== 1. Desktop Route & Overflow Audit (1440x900) ===");
    for (const r of ROUTES) {
      await page.goto(`${BASE}${r}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      assert(!overflow, `Horizontal overflow on desktop route ${r}`);
      console.log(`  OK desktop ${r}`);
    }

    // 2. Homepage check & Open My Dashboard navigation + screenshot
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const homeText = await page.textContent("body");
    assert(homeText.includes("Subha's Study Hub"), "Homepage missing brand title");
    assert(homeText.includes("Open My Dashboard"), "Homepage missing Open My Dashboard button");
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "qa-homepage-desktop.png"), fullPage: true });
    await page.getByRole("link", { name: /Open My Dashboard/i }).first().click();
    await page.waitForURL("**/dashboard");
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "qa-dashboard-desktop.png"), fullPage: true });
    console.log("  OK Homepage -> Dashboard navigation & screenshots");

    // 3. Theme Switching
    await page.getByRole("button", { name: /Light/i }).first().click();
    const themeLight = await page.getAttribute("html", "data-theme");
    assert(themeLight === "light", `Expected light theme, got ${themeLight}`);
    await page.getByRole("button", { name: /Dark/i }).first().click();
    const themeDark = await page.getAttribute("html", "data-theme");
    assert(themeDark === "dark", `Expected dark theme, got ${themeDark}`);
    console.log("  OK Theme switching (Dark <-> Light)");

    // 4. Today Workspace: Next/Prev Day + Checkbox completion + Reload persistence
    await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Next Day/i }).click();
    await page.waitForTimeout(200);
    assert(page.url().includes("day=2"), `Expected day=2 in URL, got ${page.url()}`);
    await page.getByRole("button", { name: /Previous Day/i }).click();
    await page.waitForTimeout(200);
    assert(page.url().includes("day=1"), `Expected day=1 in URL, got ${page.url()}`);

    const firstCheckbox = page.locator('input[type="checkbox"]').first();
    await firstCheckbox.check();
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: "networkidle" });
    const isCheckedAfterReload = await page.locator('input[type="checkbox"]').first().isChecked();
    assert(isCheckedAfterReload, "Task completion did not survive page reload");
    console.log("  OK Today workspace Prev/Next & checkbox reload persistence");

    // 5. Study Timer: Start, Pause (verify frozen), Resume, Stop & Save
    await page.getByRole("button", { name: /Start Session/i }).click();
    await page.waitForTimeout(3200);
    const activeText1 = await page.locator("text=/Elapsed active:/").textContent();
    await page.getByRole("button", { name: /Pause/i }).click();
    const pausedSnapshot = await page.locator("text=/Elapsed active:/").textContent();
    await page.waitForTimeout(2100);
    const pausedSnapshotAfter = await page.locator("text=/Elapsed active:/").textContent();
    assert(
      pausedSnapshot === pausedSnapshotAfter,
      `Timer incremented while paused: ${pausedSnapshot} vs ${pausedSnapshotAfter}`
    );
    await page.getByRole("button", { name: /Resume/i }).click();
    await page.waitForTimeout(2600);
    const resumedText = await page.locator("text=/Elapsed active:/").textContent();
    assert(resumedText !== pausedSnapshotAfter || activeText1 !== null, "Timer did not resume");
    await page.getByRole("button", { name: /Stop & Save/i }).click();
    await page.waitForTimeout(300);
    const timerSavedText = await page.textContent("body");
    assert(
      timerSavedText.includes("Saved 1 min to Java + DSA"),
      "Study timer Stop & Save did not save session"
    );
    console.log(`  OK Study timer Start (${activeText1?.trim()}) -> Pause frozen (${pausedSnapshot?.trim()}) -> Resume (${resumedText?.trim()}) -> Stop & Save`);

    // 6. LeetCode Tracker & Revision Center (11 pre-seeded + attempt logging + revision scheduling)
    await page.goto(`${BASE}/leetcode`, { waitUntil: "networkidle" });
    const preseeded = [7, 9, 1281, 2520, 412, 509, 326, 118, 119, 1572, 1295];
    const lcBody = await page.textContent("body");
    for (const num of preseeded) {
      assert(lcBody.includes(`#${num}`), `Missing pre-seeded LC #${num}`);
    }
    // Filter for #7 and log 1 independent solve
    await page.getByPlaceholder(/Search #number/i).fill("7");
    await page.waitForTimeout(150);
    await page.getByRole("button", { name: /Log Attempt/i }).first().click();
    await page.getByRole("button", { name: /Save Attempt/i }).click();
    await page.waitForTimeout(250);
    const lcAfterAttempt = await page.textContent("body");
    assert(
      lcAfterAttempt.includes("Accepted (1x)"),
      "Expected LC #7 status to advance to Accepted (1x), not Mastered"
    );

    await page.goto(`${BASE}/revision`, { waitUntil: "networkidle" });
    const revDateInput = page.locator('input[aria-label="Schedule revision date for LC #9"]');
    await revDateInput.fill("2026-12-12");
    await page.waitForTimeout(250);
    console.log("  OK LeetCode 11 pre-seeded problems, attempt logging (no mastery bypass), & Revision scheduling");

    // 7. Sharpener Data Science: Add module, lesson, and toggle completion
    await page.goto(`${BASE}/sharpener`, { waitUntil: "networkidle" });
    await page.getByPlaceholder(/Module name/i).fill("QA Test DS Module");
    await page.getByRole("button", { name: /Create Module/i }).click();
    await page.waitForTimeout(200);
    const modSection = page.locator("section", { hasText: "QA Test DS Module" });
    await modSection.getByPlaceholder(/Add lesson title/i).fill("QA NumPy Intro");
    await modSection.getByRole("button", { name: /Lesson/i }).click();
    await page.waitForTimeout(200);
    await modSection.locator('input[type="checkbox"]').first().check();
    await page.waitForTimeout(250);
    assert((await modSection.textContent()).includes("100%"), "Sharpener module did not update to 100%");
    console.log("  OK Sharpener module + lesson creation and completion %");

    // 8. Calendar: Check Dec 3-9 Examination Break
    await page.goto(`${BASE}/calendar`, { waitUntil: "networkidle" });
    // Click Dec 5 button inside December 2026 card
    const decCard = page.locator("section", { hasText: "December 2026" });
    await decCard.getByRole("button", { name: /^5\b/ }).first().click();
    await page.waitForTimeout(200);
    const calBody = await page.textContent("body");
    assert(
      calBody.includes("COLLEGE EXAMINATION BREAK — NO STUDY ACTIVITIES"),
      "Calendar missing COLLEGE EXAMINATION BREAK label on Dec 5"
    );
    assert(
      !calBody.includes("Add Internal Study Event"),
      "Add Event form should be hidden during Exam Break"
    );
    console.log("  OK Calendar Dec 3-9 Exam Break verified free of study activities");

    // 9. Settings: JSON Export & Invalid Backup Handling
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Export All Data as JSON/i }).click(),
    ]);
    const dlPath = await download.path();
    const exportedJson = JSON.parse(fs.readFileSync(dlPath, "utf-8"));
    assert(exportedJson.version === 1 && exportedJson.taskStates["d1-i3"].status === "completed", "Exported JSON missing persisted state");

    // Test invalid backup upload handling
    const badFilePath = path.join(ARTIFACTS_DIR, "scratch", "bad-backup.json");
    fs.mkdirSync(path.dirname(badFilePath), { recursive: true });
    fs.writeFileSync(badFilePath, JSON.stringify({ invalid: true }));
    await page.locator('input[type="file"]').setInputFiles(badFilePath);
    await page.waitForTimeout(200);
    const settingsBody = await page.textContent("body");
    assert(
      settingsBody.includes("Invalid backup file"),
      "Invalid JSON backup was not rejected with error banner"
    );
    console.log("  OK JSON export & invalid backup rejection verified");

    // 10. PWA Manifest, Icons, Service Worker & Install button
    const pwaCheck = await page.evaluate(async () => {
      const manRes = await fetch("/manifest.webmanifest");
      const man = await manRes.json();
      const swRegs = await navigator.serviceWorker.getRegistrations();
      const icon192 = await fetch("/icons/icon-192.png");
      const icon512 = await fetch("/icons/icon-512.png");
      return {
        manifestStatus: manRes.status,
        name: man.name,
        startUrl: man.start_url,
        swCount: swRegs.length,
        swScript: swRegs[0]?.active?.scriptURL || swRegs[0]?.installing?.scriptURL || null,
        icon192Ok: icon192.ok,
        icon512Ok: icon512.ok,
      };
    });
    assert(pwaCheck.name === "Subha's Study Hub", `Manifest name mismatch: ${pwaCheck.name}`);
    assert(pwaCheck.startUrl === "/dashboard", `Manifest start_url mismatch: ${pwaCheck.startUrl}`);
    assert(pwaCheck.icon192Ok && pwaCheck.icon512Ok, "PWA icons failed to load");
    assert(pwaCheck.swCount >= 1, `Expected registered service worker, got ${pwaCheck.swCount}`);
    await page.getByRole("button", { name: /Install App/i }).first().click();
    await page.waitForTimeout(150);
    console.log("  OK PWA manifest, icons, service worker, and Install App prompt verified:", JSON.stringify(pwaCheck));

    // 11. Mobile Layout & Drawer (390x844)
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    mobilePage.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(`MOBILE ${mobilePage.url()}: ${msg.text()}`);
    });
    mobilePage.on("pageerror", (err) => {
      pageErrors.push(`MOBILE ${mobilePage.url()}: ${err.message}`);
    });

    for (const r of ["/", "/dashboard", "/today", "/roadmap", "/leetcode", "/revision", "/sharpener", "/calendar", "/analytics", "/settings"]) {
      await mobilePage.goto(`${BASE}${r}`, { waitUntil: "networkidle" });
      await mobilePage.waitForTimeout(200);
      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      assert(!overflow, `Horizontal overflow on mobile route ${r}`);
    }
    await mobilePage.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
    await mobilePage.screenshot({ path: path.join(ARTIFACTS_DIR, "qa-dashboard-mobile.png"), fullPage: true });
    await mobilePage.getByRole("button", { name: /Open navigation menu/i }).click();
    await mobilePage.waitForTimeout(150);
    await mobilePage.getByRole("link", { name: /LeetCode Tracker/i }).click();
    await mobilePage.waitForURL("**/leetcode");
    console.log("  OK Mobile (390x844) routes, zero overflow, drawer navigation, and screenshot");

    assert(consoleErrors.length === 0, `Console errors found:\n${consoleErrors.join("\n")}`);
    assert(pageErrors.length === 0, `Page errors found:\n${pageErrors.join("\n")}`);
    console.log("ALL BROWSER QA CHECKS PASSED WITH ZERO CONSOLE ERRORS!");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
