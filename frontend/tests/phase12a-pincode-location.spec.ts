import { test, expect } from "@playwright/test";
import fs from "node:fs";

const QA_PASS =
  process.env.QA_SEED_PASSWORD ||
  (() => {
    const m = fs.existsSync(".env")
      ? fs.readFileSync(".env", "utf8").match(/^QA_SEED_PASSWORD="?([^"\r\n]+)"?/m)
      : null;
    return m ? m[1] : "";
  })();

test.describe("Phase 12A: Global PIN-Code Location & Serviceability", () => {
  test("First-visit popup, Not Now dismissal, and reopening in a fresh visit", async ({ browser }) => {
    const ctx1 = await browser.newContext();
    const page1 = await ctx1.newPage();
    await page1.goto("/");

    const heading = page1.getByRole("heading", { name: "Where do you need service?" });
    await expect(heading).toBeVisible({ timeout: 5000 });

    await page1.getByRole("button", { name: "Not Now" }).click();
    await expect(heading).toBeHidden();

    // Should stay dismissed during the same session after navigation
    await page1.goto("/services");
    await page1.waitForTimeout(1200);
    await expect(heading).toBeHidden();
    await expect(page1.getByTestId("location-selector-trigger").first()).toContainText("Enter PIN code");
    await ctx1.close();

    // Fresh visit (new context) without saved PIN should show the popup again
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await page2.goto("/");
    await expect(page2.getByRole("heading", { name: "Where do you need service?" })).toBeVisible({
      timeout: 5000,
    });
    await ctx2.close();
  });

  test("Invalid PIN, unsupported PIN (Remote allowed), and valid supported PIN persistence", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Where do you need service?" })).toBeVisible({
      timeout: 5000,
    });

    const input = page.getByTestId("first-visit-pin-input");
    const submitBtn = page.getByRole("button", { name: "Check Availability" });

    // Invalid PIN
    await input.fill("000123");
    await submitBtn.click();
    await expect(
      page.getByRole("region", { name: "Where do you need service?" }).getByRole("alert")
    ).toContainText("valid 6-digit Indian PIN code");

    // Valid PIN without onsite coverage
    await input.fill("999999");
    await submitBtn.click();
    await expect(page.getByText("Onsite services not available in 999999")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Remote Services" })).toBeVisible();

    // Valid supported Mumbai PIN (400053 - Andheri West)
    await input.fill("400053");
    await submitBtn.click();

    const trigger = page.getByTestId("location-selector-trigger").first();
    await expect(trigger).toContainText("400053");
    await expect(trigger).toContainText("Andheri West");

    // Persists across navigation and reload
    await page.goto("/services?deliveryType=ONSITE");
    await expect(page.getByTestId("location-selector-trigger").first()).toContainText("400053");
    await page.reload();
    await expect(page.getByTestId("location-selector-trigger").first()).toContainText("400053");
  });

  test("Remote services remain visible without PIN, and Service Detail shows PIN availability", async ({
    page,
  }) => {
    await page.goto("/services?deliveryType=REMOTE");
    await expect(page.locator('a[href^="/services/"]').first()).toBeVisible();

    // Open an onsite service detail page with 400053
    await page.goto("/services?pinCode=400053&deliveryType=ONSITE");
    const firstOnsite = page.locator('a[href^="/services/"]').first();
    await expect(firstOnsite).toBeVisible();
    await firstOnsite.click();

    const banner = page.getByTestId("service-location-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Check PIN Availability");
  });

  test("Staff receives no automatic customer location popup", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#email", "qa-staff-a1@crescent.local");
    await page.fill("#password", QA_PASS);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/");
    await page.waitForTimeout(1300);
    await expect(page.getByRole("heading", { name: "Where do you need service?" })).toBeHidden();
  });
});
