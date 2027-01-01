import { test, expect } from "@playwright/test";

test.describe("Step 2: Customer Location Management (GPS, Map, Saved Addresses & Manual)", () => {
  test("Guest manual address entry persists across reload and filters onsite discovery", async ({ page }) => {
    await page.goto("/");

    const trigger = page.getByTestId("location-selector-trigger").first();
    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("Select your location");

    await trigger.click();
    await page.getByRole("button", { name: "Manual" }).click();

    await page.fill("#loc-pin", "400001");
    await page.fill("#loc-house", "12A");
    await page.fill("#loc-street", "Fort Road");
    await page.fill("#loc-area", "Fort");
    await page.fill("#loc-city", "Mumbai");
    await page.fill("#loc-state", "Maharashtra");

    await page.getByRole("button", { name: "Confirm Location" }).click();

    await expect(trigger).toContainText("400001");

    // Reload page and confirm guest location persists
    await page.reload();
    await expect(page.getByTestId("location-selector-trigger").first()).toContainText("400001");

    // Navigate to /services?deliveryType=ONSITE and verify 400001 onsite service is discoverable
    await page.goto("/services?deliveryType=ONSITE");
    await expect(page.locator("text=QA Deep Clean Service").first()).toBeVisible();
  });

  test("GPS permission granted resolves address, and missing PIN prompts manual confirmation", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      permissions: ["geolocation"],
      geolocation: { latitude: 19.0522, longitude: 72.9005 },
    });
    const page = await context.newPage();

    await page.route("**/api/location/reverse**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          location: {
            displayName: "Chembur, Mumbai, Maharashtra, India",
            houseNumber: "402",
            street: "VN Purav Marg",
            area: "Chembur",
            city: "Mumbai",
            state: "Maharashtra",
            country: "India",
            pinCode: null,
            pinCodeReliable: false,
            lat: 19.0522,
            lon: 72.9005,
          },
        }),
      });
    });

    await page.goto("/");
    await page.getByTestId("location-selector-trigger").first().click();
    await page.getByRole("button", { name: "Current GPS" }).click();
    await page.getByRole("button", { name: "Use my current location" }).click();

    await expect(
      page.locator("text=We could not reliably determine your 6-digit Indian PIN code")
    ).toBeVisible();

    await page.fill("#loc-pin", "400071");
    await page.getByRole("button", { name: "Confirm Location" }).click();
    await expect(page.getByTestId("location-selector-trigger").first()).toContainText("400071");

    await context.close();
  });

  test("GPS denied and reverse-geocoding failure show clear manual/map fallback", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: (_ok: unknown, err: (e: { code: number; PERMISSION_DENIED: number }) => void) => {
            err({ code: 1, PERMISSION_DENIED: 1 });
          },
        },
        configurable: true,
      });
    });

    await page.goto("/");
    await page.getByTestId("location-selector-trigger").first().click();
    await page.getByRole("button", { name: "Current GPS" }).click();
    await page.getByRole("button", { name: "Use my current location" }).click();

    await expect(page.locator("text=Location permission was denied")).toBeVisible();

    // Switch to Map & Search tab and verify interactive map + reverse-geocode failure fallback
    await page.route("**/api/location/reverse**", async (route) => {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ error: "Reverse geocoding failed" }),
      });
    });

    await page.getByRole("button", { name: "Map & Search" }).click();
    await expect(page.getByTestId("interactive-map-container")).toBeVisible();
    await page.getByRole("button", { name: "Confirm Pin Location" }).click();
    await expect(page.locator("text=Reverse geocoding failed")).toBeVisible();
    await page.getByRole("button", { name: "Enter Manually" }).click();
    await expect(page.locator("#loc-pin")).toBeVisible();
  });
});
