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

test.describe("Customer Booking UX: No Staff Selection", () => {
  test("Service booking form omits staff/engineer selection on desktop and mobile and creates booking without staff", async ({
    page,
  }) => {
    // 1. Login as QA Customer 1
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.fill("#email", "qa-customer-1@crescent.local");
    await page.fill("#password", QA_PASS);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Navigate to a service detail page via /services?pinCode=400001
    await page.goto("/services?pinCode=400001", { waitUntil: "networkidle" });
    const firstServiceLink = page.locator('a[href^="/services/"]').first();
    await expect(firstServiceLink).toBeVisible();
    await firstServiceLink.click();
    await expect(page).toHaveURL(/\/services\/.+/);

    // 3. Verify no staff/engineer selection field exists on desktop
    await expect(page.locator("#staff-select")).toHaveCount(0);
    await expect(page.getByText("Preferred Staff (Optional)")).toHaveCount(0);
    await expect(page.getByText("Any available professional")).toHaveCount(0);

    // 4. Verify responsive mobile viewport also has no staff selector or overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("#staff-select")).toHaveCount(0);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);

    // 5. Verify date, time slot, and submit button are present, and intercept POST /api/bookings to verify no staffId is sent
    const bookingForm = page.locator("form").filter({ has: page.locator("#booking-date") });
    await expect(page.locator("#booking-date")).toBeVisible();
    await expect(page.getByText("Select Time Slot")).toBeVisible();
    await expect(bookingForm.locator('button[type="submit"]')).toBeVisible();

    const bookingReqPromise = page.waitForRequest(
      (req) => req.url().includes("/api/bookings") && req.method() === "POST"
    );
    const firstEnabledSlot = bookingForm
      .locator('button[type="button"]:not([disabled])')
      .filter({ hasText: /AM|PM/ })
      .first();
    if ((await firstEnabledSlot.count()) > 0) {
      await firstEnabledSlot.click();
    }
    const pinInput = bookingForm.locator("#booking-pin");
    if ((await pinInput.count()) > 0) {
      await pinInput.fill("400001");
    }
    await bookingForm.locator('button[type="submit"]').click();
    const bookingReq = await bookingReqPromise;
    const payload = bookingReq.postDataJSON() as Record<string, unknown>;
    expect(payload.staffId).toBeUndefined();
    expect(payload.assignedStaffId).toBeUndefined();
    expect(payload.employeeId).toBeUndefined();
    expect(payload.engineerId).toBeUndefined();
  });
});
