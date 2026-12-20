/**
 * Browser tests. Run with: npm run test:e2e
 * The vote test needs Cloudflare's always-pass Turnstile TEST keys in .env
 * (1x00000000000000000000AA / 1x0000000000000000000000000000000AA), because a real widget
 * cannot be solved from an automated browser. With real keys that test is skipped.
 */
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

function siteKeyIsTest(): boolean {
  try {
    const env = readFileSync(`${process.cwd()}/.env`, "utf8");
    const m = /^NEXT_PUBLIC_TURNSTILE_SITE_KEY=(.*)$/m.exec(env);
    return !!m && m[1].trim().startsWith("1x00000000000000000000");
  } catch {
    return false;
  }
}

test("home renders RTL Arabic with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("إنترنت غير محدود");
  expect(errors.filter((e) => !/favicon|Failed to load resource/.test(e))).toEqual([]);
});

test("statistics is tabbed, the tab lives in the URL, and the map has 27 governorates", async ({ page }) => {
  await page.goto("/statistics");
  await expect(page.getByRole("tab", { name: "نظرة عامة" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "المحافظات" }).click();
  await expect(page).toHaveURL(/tab=map/);
  const map = page.getByRole("group", { name: /خريطة المحافظات/ });
  await expect(map.getByRole("button")).toHaveCount(27);

  // A shared link opens the same section.
  await page.goto("/statistics?tab=categories");
  await expect(page.getByRole("tab", { name: "الفئات والتجديد" })).toHaveAttribute("aria-selected", "true");
});

test("no horizontal overflow at phone widths", async ({ page }) => {
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/statistics", "/vote", "/about"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.body.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("accessibility: no serious or critical violations on the main pages", async ({ page }) => {
  for (const path of ["/", "/vote", "/statistics?tab=map", "/about", "/privacy"]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${path} → ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});

test("full vote → card → verify page", async ({ page, context }) => {
  test.skip(!siteKeyIsTest(), "needs Cloudflare Turnstile test keys in .env; a real widget cannot be solved from an automated browser");
  await context.clearCookies();
  await page.goto("/vote");
  await page.getByLabel(/الاسم الأول/).fill("مشارك تجريبي");
  await page.getByLabel("المحافظة").selectOption("cairo");
  await page.getByText("طالب أو باحث").click();
  await page.getByRole("button", { name: "التالي" }).click();
  await page.getByText("نفاد الباقة قبل منتصف الشهر").click();
  await page.getByText("ثلاث مرات").click();
  await page.getByText("أؤيد", { exact: true }).click();
  await page.getByRole("button", { name: "التالي" }).click();
  // Cloudflare can put an interactive challenge overlay over the page on a mobile user agent, which
  // swallows pointer events. Set the consent directly so the test does not fight the anti-bot widget.
  await page.locator("#consent").check({ force: true });
  await page.waitForTimeout(4500); // respect the server-side minimum fill time
  await expect(page.getByRole("button", { name: "إرسال المشاركة" })).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("button", { name: "إرسال المشاركة" }).click();
  await page.waitForURL(/\/card\/.+/);
  await expect(page.getByText("مؤيد لإنترنت غير محدود")).toBeVisible();
  const token = page.url().split("/card/")[1];
  await page.goto(`/verify/${token}`);
  await expect(page.getByText("سجل المشاركة موجود")).toBeVisible();
});
