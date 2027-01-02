import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

function readEnvVar(name: string): string {
  if (process.env[name]) return process.env[name]!;
  for (const candidate of [".env.staging", ".env", "../.env.staging", "../.env"]) {
    const p = path.resolve(process.cwd(), candidate);
    if (fs.existsSync(p)) {
      const m = fs.readFileSync(p, "utf8").match(new RegExp(`^${name}="?([^"\\r\\n]+)"?`, "m"));
      if (m) return m[1];
    }
  }
  return "";
}

const DEMO_PASS = process.env.DEMO_SEED_PASSWORD || "Pass123!";
const QA_PASS = readEnvVar("QA_SEED_PASSWORD");

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

const MOBILE_VIEWPORTS = [
  { name: "320x720", width: 320, height: 720 },
  { name: "360x800", width: 360, height: 800 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
];

test.describe("Dedicated Mobile Menu Pages — All 5 Roles", () => {
  test("CUSTOMER: opens /menu from bottom nav, searches, navigates, toggles theme, back nav & logout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "c1@crescent.test", DEMO_PASS);
    await page.goto("/dashboard?tab=bookings");

    const bottomNav = page.getByRole("navigation", { name: "Mobile bottom navigation" });
    await expect(bottomNav).toBeVisible();
    await bottomNav.getByRole("link", { name: "Menu" }).click();

    await expect(page).toHaveURL(/\/menu$/);
    await expect(page.getByTestId("mobile-menu-page")).toBeVisible();
    await expect(page.getByTestId("menu-role-badge")).toHaveText("Customer");
    await expect(bottomNav.getByRole("link", { name: "Menu" })).toHaveAttribute("aria-current", "page");

    // Role-specific items visible, admin items absent
    for (const label of [
      "Dashboard",
      "Browse Services",
      "Categories",
      "My Bookings",
      "Favorites",
      "Messages",
      "Notifications",
      "Saved Addresses",
      "Profile",
      "Settings",
    ]) {
      await expect(page.getByTestId("mobile-menu-page").getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /Admin Management/i })).toHaveCount(0);

    // Search filters menu items
    const search = page.getByTestId("mobile-menu-search");
    await search.fill("Saved Addresses");
    await expect(page.getByRole("link", { name: /Saved Addresses/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Favorites/i })).toHaveCount(0);
    await page.getByRole("button", { name: "Clear search" }).click();

    // Dark & light theme toggle
    const initialDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    await page.getByTestId("mobile-menu-page").getByRole("button", { name: "Toggle theme" }).click();
    const toggledDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    expect(toggledDark).not.toBe(initialDark);
    await page.getByTestId("mobile-menu-page").getByRole("button", { name: "Toggle theme" }).click();

    // Viewport overflow checks across 320, 360, 390, 768
    for (const vp of MOBILE_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertNoHorizontalOverflow(page);
    }

    // Navigate to Favorites via Menu item
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("mobile-menu-page").getByRole("link", { name: /Favorites/i }).click();
    await expect(page).toHaveURL(/\/dashboard\?tab=favorites/);

    // Back navigation returns to /menu
    await page.goBack();
    await expect(page).toHaveURL(/\/menu$/);

    // Logout with confirmation
    await page.getByTestId("mobile-menu-logout").click();
    await expect(page.getByRole("heading", { name: "Sign out of Crescent?" })).toBeVisible();
    await page.getByTestId("confirm-logout-button").click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("PROVIDER: role-specific menu items & navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "provider@crescent.test", DEMO_PASS);
    await page.goto("/dashboard?tab=overview");

    await page.getByTestId("mobile-bottom-nav").getByRole("link", { name: "Menu" }).click();
    await expect(page).toHaveURL(/\/menu$/);
    await expect(page.getByTestId("menu-role-badge")).toHaveText("Provider");

    for (const label of [
      "Overview",
      "Bookings",
      "Services",
      "Manage Staff",
      "Staff Assignments",
      "Availability",
      "Service Areas",
      "Finance",
      "Messages",
      "Notifications",
      "Profile",
      "Settings",
    ]) {
      await expect(page.getByTestId("mobile-menu-page").getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }

    await assertNoHorizontalOverflow(page);
    await page.getByTestId("mobile-menu-page").getByRole("link", { name: /Service Areas/i }).click();
    await expect(page).toHaveURL(/\/dashboard\?tab=service-areas/);
  });

  test("STAFF: role-specific menu items & navigation", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "s1@crescent.test", DEMO_PASS);
    await page.goto("/dashboard?tab=overview");

    await page.getByTestId("mobile-bottom-nav").getByRole("link", { name: "Menu" }).click();
    await expect(page).toHaveURL(/\/menu$/);
    await expect(page.getByTestId("menu-role-badge")).toHaveText("Staff");

    for (const label of [
      "Overview",
      "Job Offers",
      "Assigned Jobs",
      "Schedule",
      "Notifications",
      "Messages",
      "Profile",
      "Settings",
    ]) {
      await expect(page.getByTestId("mobile-menu-page").getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /Manage Staff/i })).toHaveCount(0);

    await assertNoHorizontalOverflow(page);
    await page.getByTestId("mobile-menu-page").getByRole("link", { name: /^Schedule/i }).click();
    await expect(page).toHaveURL(/\/dashboard\?tab=schedule/);
  });

  test("ADMIN: /admin/menu hides Super Admin routes and preserves desktop sidebar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "admin@crescent.test", DEMO_PASS);
    await page.goto("/admin");

    const adminBottomNav = page.getByRole("navigation", { name: "Admin mobile navigation" });
    await expect(adminBottomNav).toBeVisible();
    await adminBottomNav.getByRole("link", { name: "Menu" }).click();

    await expect(page).toHaveURL(/\/admin\/menu$/);
    await expect(page.getByTestId("menu-role-badge")).toHaveText("Admin");
    await expect(adminBottomNav.getByRole("link", { name: "Menu" })).toHaveAttribute("aria-current", "page");

    for (const label of [
      "Overview",
      "Providers",
      "Customers and Users",
      "Services",
      "Bookings",
      "Finance and Refunds",
      "Operations",
      "Notifications",
      "Profile",
      "Settings",
    ]) {
      await expect(page.getByTestId("mobile-menu-page").getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }

    // Must NOT expose Super Admin functions to ADMIN
    await expect(page.getByRole("link", { name: /Admin Management/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Role Management/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Platform Settings/i })).toHaveCount(0);

    await assertNoHorizontalOverflow(page);

    // Desktop regression: sidebar visible, mobile bottom nav hidden
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin");
    await expect(page.locator("aside")).toBeVisible();
    await expect(adminBottomNav).toBeHidden();
  });

  test("SUPER_ADMIN: /admin/menu shows full governance & platform items", async ({ page }) => {
    test.skip(!QA_PASS, "QA_SEED_PASSWORD is required for qa-superadmin@crescent.local");

    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "qa-superadmin@crescent.local", QA_PASS);
    await page.goto("/admin");

    const adminBottomNav = page.getByRole("navigation", { name: "Admin mobile navigation" });
    await adminBottomNav.getByRole("link", { name: "Menu" }).click();

    await expect(page).toHaveURL(/\/admin\/menu$/);
    await expect(page.getByTestId("menu-role-badge")).toHaveText("Super Admin");

    for (const label of [
      "Overview",
      "Admin Management",
      "Role Management",
      "Providers",
      "Users",
      "Services",
      "Bookings",
      "Finance",
      "Platform Settings",
      "System Operations",
      "Security",
      "Audit and Operations",
    ]) {
      await expect(page.getByTestId("mobile-menu-page").getByRole("link", { name: new RegExp(`^${label}`) }).first()).toBeVisible();
    }

    await assertNoHorizontalOverflow(page);
    await page.getByTestId("mobile-menu-page").getByRole("link", { name: /Audit and Operations/i }).click();
    await expect(page).toHaveURL(/\/admin\/audit-logs/);
  });

  test("Desktop dashboard navigation remains unchanged for CUSTOMER", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, "c1@crescent.test", DEMO_PASS);
    await page.goto("/dashboard");

    await expect(page.getByRole("complementary")).toBeVisible();
    await expect(page.getByTestId("mobile-bottom-nav").first()).toBeHidden();
  });
});
