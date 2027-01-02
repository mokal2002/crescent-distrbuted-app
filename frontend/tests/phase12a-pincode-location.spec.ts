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

test.describe("Phase 12A.1: PIN-Only Selector & Booking/Profile Address Management", () => {
  test("Homepage location selector is PIN-only (no GPS, no Map, no Manual full-address tabs)", async ({
    browser,
  }) => {
    const ctx1 = await browser.newContext();
    const page1 = await ctx1.newPage();
    await page1.goto("/");

    const heading = page1.getByRole("heading", { name: "Choose your service location" });
    await expect(heading).toBeVisible({ timeout: 5000 });

    // Confirm GPS, Map, Saved, and Manual full-address options are NOT in homepage location popup
    await expect(page1.getByRole("button", { name: "Current GPS" })).toHaveCount(0);
    await expect(page1.getByRole("button", { name: "Map & Search" })).toHaveCount(0);
    await expect(page1.getByRole("button", { name: /Use GPS/i })).toHaveCount(0);
    await expect(page1.locator("#loc-house")).toHaveCount(0);

    await page1.getByRole("button", { name: "Not Now" }).click();
    await expect(heading).toBeHidden();

    // Clicking navbar trigger reopens the PIN-only modal
    await page1.getByTestId("location-selector-trigger").first().click();
    await expect(heading).toBeVisible();
    await ctx1.close();
  });

  test("Invalid PIN, unsupported PIN (Remote allowed), and valid supported PIN persistence", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Choose your service location" })).toBeVisible({
      timeout: 5000,
    });

    const input = page.getByTestId("first-visit-pin-input");
    const submitBtn = page.getByRole("button", { name: "Check Availability" });

    // Invalid PIN
    await input.fill("000123");
    await submitBtn.click();
    await expect(
      page.getByRole("region", { name: "Choose your service location" }).getByRole("alert")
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

    await page.goto("/services?pinCode=400053&deliveryType=ONSITE");
    const firstOnsite = page.locator('a[href^="/services/"]').first();
    await expect(firstOnsite).toBeVisible();
    await firstOnsite.click();

    const banner = page.getByTestId("service-location-banner");
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Check PIN Availability");
  });

  test("Customer onsite booking shows full address form + Save checkbox, and Profile manages Saved Addresses", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#email", "qa-customer-1@crescent.local");
    await page.fill("#password", QA_PASS);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    // Verify Saved Addresses section exists in Customer Profile
    await page.goto("/dashboard?tab=profile");
    await expect(page.getByText("Saved Addresses", { exact: true })).toBeVisible();

    // Visit an onsite service and verify full address entry + Save checkbox (and no Map/GPS button)
    await page.goto("/services?pinCode=400053&deliveryType=ONSITE");
    await page.locator('a[href^="/services/"]').first().click();

    await expect(page.getByRole("button", { name: "Map / GPS" })).toHaveCount(0);
    const oneTimeBtn = page.getByRole("button", { name: /Enter a one-time address instead/i });
    if (await oneTimeBtn.isVisible()) {
      await oneTimeBtn.click();
    }
    await expect(page.locator("#booking-pin")).toBeVisible();
    await expect(page.locator("#booking-house")).toBeVisible();
    await expect(page.locator("#booking-street")).toBeVisible();
    await expect(page.locator("#booking-city")).toBeVisible();
    await expect(page.locator("#booking-state")).toBeVisible();
    await expect(page.getByText("Save this address for future bookings")).toBeVisible();
  });

  test("Staff receives no automatic customer location popup", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#email", "qa-staff-a1@crescent.local");
    await page.fill("#password", QA_PASS);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/");
    await page.waitForTimeout(1300);
    await expect(page.getByRole("heading", { name: "Choose your service location" })).toBeHidden();
  });
});
