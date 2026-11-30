import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const baseURL = process.env.BASE_URL || "http://127.0.0.1:4173";
await mkdir("playwright-results", { recursive: true });

const browser = await chromium.launch({ headless: true });
const devices = [
  { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1440, height: 1000 }, isMobile: false, hasTouch: false },
];

for (const device of devices) {
  const context = await browser.newContext({
    viewport: device.viewport,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
    deviceScaleFactor: device.isMobile ? 2 : 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));

  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.locator(".intro-splash").waitFor({ state: "detached", timeout: 6000 }).catch(() => {});
  await page.screenshot({ path: `playwright-results/${device.name}-home.png`, fullPage: true });

  const browseButton = page.getByRole("button", { name: /browse pharmacy/i });
  if (await browseButton.count()) {
    await browseButton.first().click();
  } else {
    const pharmacyTab = page.getByRole("button", { name: /pharmacy/i });
    if (await pharmacyTab.count()) await pharmacyTab.first().click();
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: `playwright-results/${device.name}-categories.png`, fullPage: true });

  const categoryButton = page.getByRole("button", { name: /cold, flu & pain/i });
  if (await categoryButton.count()) {
    await categoryButton.first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `playwright-results/${device.name}-category-detail.png`, fullPage: true });
  }

  if (errors.length) {
    console.error(`${device.name} browser errors:`, errors);
    process.exitCode = 1;
  }
  await context.close();
}
await browser.close();
