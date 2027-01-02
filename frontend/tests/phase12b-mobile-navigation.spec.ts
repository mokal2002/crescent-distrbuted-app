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

test.describe("Phase 12B: Global Mobile Navigation & Responsive UX", () => {
  test("Traditional footer is hidden on mobile (390x844) and visible on desktop (1440x900)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/", "/services", "/categories", "/about"]) {
      await page.goto(route);
      await expect(page.locator("footer")).toBeHidden();
      await expect(page.getByTestId("mobile-bottom-nav")).toBeVisible();
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.getByTestId("mobile-bottom-nav")).toBeHidden();
  });

  test("Searchable mobile menu page filters items and navigates cleanly", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const bottomNav = page.getByTestId("mobile-bottom-nav");
    await bottomNav.getByRole("link", { name: "Menu" }).click();
    await expect(page).toHaveURL(/\/menu$/);

    const searchInput = page.getByTestId("mobile-menu-search");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("Privacy");

    const privacyLink = page.getByRole("link", { name: /Privacy Policy/i });
    await expect(privacyLink).toBeVisible();
    await privacyLink.click();

    await expect(page).toHaveURL(/\/privacy/);
    await expect(page.getByTestId("mobile-bottom-nav")).toBeVisible();
  });

  test("Mobile Service Filter Drawer hides desktop sidebar and applies filters on 390x844", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/services");

    // Desktop sidebar is hidden on mobile
    await expect(page.locator("aside")).toBeHidden();

    const filtersBtn = page.getByTestId("mobile-filters-trigger");
    await expect(filtersBtn).toBeVisible();
    await filtersBtn.click();

    await expect(page.getByRole("heading", { name: "Filter Services" })).toBeVisible();
    await page.locator("#mf-delivery").selectOption("REMOTE");
    await page.getByRole("button", { name: "Apply Filters" }).click();

    await expect(page).toHaveURL(/deliveryType=REMOTE/);
    await expect(page.getByRole("heading", { name: "Filter Services" })).toBeHidden();
  });

  test("Role-specific persistent bottom navigation for Customer, Provider, Staff, and Super Admin", async ({
    browser,
  }) => {
    const roles = [
      {
        email: "qa-customer-1@crescent.local",
        startUrl: "/dashboard",
        expectedTabs: ["Home", "Search", "Bookings", "Alerts", "Menu"],
        forbiddenTabs: ["Staff", "Finance"],
      },
      {
        email: "qa-provider-a@crescent.local",
        startUrl: "/dashboard",
        expectedTabs: ["Overview", "Bookings", "Services", "Staff", "Menu"],
        forbiddenTabs: ["Finance"],
      },
      {
        email: "qa-staff-a1@crescent.local",
        startUrl: "/dashboard",
        expectedTabs: ["Overview", "Jobs", "Schedule", "Alerts", "Menu"],
        forbiddenTabs: ["Staff", "Services"],
      },
      {
        email: "qa-superadmin@crescent.local",
        startUrl: "/admin",
        expectedTabs: ["Overview", "Bookings", "Services", "Finance", "Menu"],
        forbiddenTabs: ["Jobs", "Schedule"],
      },
    ];

    for (const r of roles) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.goto("/login");
      await page.fill("#email", r.email);
      await page.fill("#password", QA_PASS);
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/dashboard/);

      if (r.startUrl !== "/dashboard") {
        await page.goto(r.startUrl);
      }

      const nav =
        r.startUrl === "/admin"
          ? page.getByRole("navigation", { name: "Admin mobile navigation" })
          : page.getByTestId("mobile-bottom-nav");

      await expect(nav).toBeVisible();
      for (const tab of r.expectedTabs) {
        await expect(nav.getByText(tab, { exact: true })).toBeVisible();
      }
      for (const forbidden of r.forbiddenTabs) {
        await expect(nav.getByText(forbidden, { exact: true })).toHaveCount(0);
      }
      await ctx.close();
    }
  });
});
