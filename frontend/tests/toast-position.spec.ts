import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "390x844", width: 390, height: 844 },
  { name: "360x800", width: 360, height: 800 },
  { name: "320x720", width: 320, height: 720 },
];

const DEMO_PASS = process.env.DEMO_SEED_PASSWORD || "Pass123!";

test.describe("Toast Notification Position — Bottom Center", () => {
  for (const vp of VIEWPORTS) {
    test(`Toast renders bottom-center within viewport at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/login");

      // Trigger a real error toast using a per-viewport synthetic email (avoids account rate limits)
      await page.fill("#email", `toast-check-${vp.width}@example.com`);
      await page.fill("#password", "WrongPassword123!");
      await page.click('button[type="submit"]');

      const toaster = page.locator("[data-sonner-toaster]");
      await expect(toaster).toHaveAttribute("data-x-position", "center");
      await expect(toaster).toHaveAttribute("data-y-position", "bottom");

      const toastEl = page.locator("[data-sonner-toast]").first();
      await expect(toastEl).toBeVisible({ timeout: 10_000 });
      // Allow Sonner's 400ms entrance transition to finish before measuring bounding box
      await page.waitForTimeout(500);

      const box = await toastEl.boundingBox();
      expect(box).not.toBeNull();
      const b = box!;

      // Within viewport
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);

      // Horizontally centered
      const toastCenterX = b.x + b.width / 2;
      const viewportCenterX = vp.width / 2;
      expect(Math.abs(toastCenterX - viewportCenterX)).toBeLessThanOrEqual(24);

      // Bottom half of viewport
      expect(b.y + b.height / 2).toBeGreaterThan(vp.height / 2);

      // Zero horizontal overflow
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test("Mobile toast renders strictly above mobile-bottom-nav at 390x844, 360x800, 320x720", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await page.fill("#email", "c2@crescent.test");
    await page.fill("#password", DEMO_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });

    for (const vp of VIEWPORTS.filter((v) => v.width < 768)) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/menu");
      const bottomNav = page.getByRole("navigation", { name: "Mobile bottom navigation" });
      await expect(bottomNav).toBeVisible();
      const navBox = await bottomNav.boundingBox();
      expect(navBox).not.toBeNull();

      // Trigger theme/profile or copy/action? On /menu, logout triggers a toast, or we can check
      // /dashboard?tab=profile save toast without signing out so we can test all 3 mobile viewports in one session!
      await page.goto("/dashboard?tab=profile");
      await page.getByRole("button", { name: /Save/i }).first().click();

      const toastEl = page.locator("[data-sonner-toast]").last();
      await expect(toastEl).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(500);

      const box = await toastEl.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(navBox!.y + 1);
      expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThanOrEqual(24);
    }
  });
});
