import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "small-mobile-320", width: 320, height: 720 },
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "large-mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "tablet-landscape-1024", width: 1024, height: 768 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "large-desktop-1920", width: 1920, height: 1080 },
];

const DEMO_PASS = "Pass123!";

test.describe("Phase 10: Complete Mobile-First Responsive Suite (9 Viewports)", () => {
  for (const vp of VIEWPORTS) {
    test(`Public pages have zero overflow and clean light/dark rendering at ${vp.name}`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const path of ["/", "/services?pinCode=400053", "/login", "/register", "/about"]) {
        await page.goto(path, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Overflow on ${path} at ${vp.name}`).toBe(false);
      }

      // Verify dark mode toggle on homepage at this viewport
      await page.goto("/", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Toggle theme" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);
      const darkOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(darkOverflow, `Dark-mode overflow at ${vp.name}`).toBe(false);

      expect(errors).toEqual([]);
    });
  }

  test("Customer, Provider, Staff, and Admin dashboards are responsive at 320px, 768px, and 1440px", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const checkVps = [
      { name: "small-mobile-320", width: 320, height: 720 },
      { name: "tablet-768", width: 768, height: 1024 },
      { name: "desktop-1440", width: 1440, height: 900 },
    ];

    const loginAs = async (email: string) => {
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.fill("#email", email);
      await page.fill("#password", DEMO_PASS);
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/dashboard/);
    };

    // Customer
    await loginAs("c1@crescent.test");
    for (const vp of checkVps) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/dashboard?tab=bookings", { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Customer dashboard overflow at ${vp.name}`).toBe(false);
    }

    // Provider (Crescent Technoserve)
    await page.context().clearCookies();
    await loginAs("provider@crescent.test");
    for (const vp of checkVps) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const tab of ["overview", "bookings", "services", "staff", "availability", "service-areas", "wallet"]) {
        await page.goto(`/dashboard?tab=${tab}`, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Provider ${tab} overflow at ${vp.name}`).toBe(false);
      }
    }

    // Staff
    await page.context().clearCookies();
    await loginAs("s1@crescent.test");
    for (const vp of checkVps) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const tab of ["overview", "bookings", "schedule", "notifications", "profile"]) {
        await page.goto(`/dashboard?tab=${tab}`, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Staff ${tab} overflow at ${vp.name}`).toBe(false);
      }
    }

    // Admin
    await page.context().clearCookies();
    await loginAs("admin@crescent.test");
    for (const vp of checkVps) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const adminPath of ["/admin", "/admin/bookings", "/admin/services", "/admin/users"]) {
        await page.goto(adminPath, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Admin ${adminPath} overflow at ${vp.name}`).toBe(false);
      }
      if (vp.width < 1024) {
        await page.getByRole("link", { name: "Open admin menu" }).click();
        await expect(page).toHaveURL(/\/admin\/menu$/);
        await expect(page.getByTestId("mobile-menu-page")).toBeVisible();
      }
    }
  });
});
