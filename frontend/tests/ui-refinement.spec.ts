import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-360", width: 360, height: 800 },
];

test.describe("UI Refinement: Navigation, Terminology & Category Carousel", () => {
  test("Homepage navigation removes Pros and Requests and preserves Services and Categories", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(nav.getByRole("link", { name: "Services" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Categories" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Pros" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Requests" })).toHaveCount(0);

    // Mobile menu page also omits Pros and Requests
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("link", { name: "Open menu" }).click();
    await expect(page).toHaveURL(/\/menu$/);
    const menuPage = page.getByTestId("mobile-menu-page");
    await expect(menuPage.getByRole("link", { name: /Browse Services/i })).toBeVisible();
    await expect(menuPage.getByRole("link", { name: /Categories/i })).toBeVisible();
    await expect(menuPage.getByRole("link", { name: /^Pros$/i })).toHaveCount(0);
    await expect(menuPage.getByRole("link", { name: /^Requests$/i })).toHaveCount(0);
  });

  test("Public-facing terminology uses Services and Providers", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByText("Trusted Local Services")).toBeVisible();
    await expect(page.getByText("For Customers & Providers")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Become a Provider", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Become a Pro", exact: true })
    ).toHaveCount(0);
  });

  test("Category carousel supports arrow buttons, keyboard navigation, and links", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    const carousel = page.getByRole("region", { name: "Service categories" });
    await expect(carousel).toBeVisible();

    const prevBtn = carousel.getByRole("button", { name: "Previous categories" });
    const nextBtn = carousel.getByRole("button", { name: "Next categories" });
    const track = carousel.getByLabel("Scrollable categories list");

    await expect(prevBtn).toBeDisabled();

    const hasOverflow = await track.evaluate(
      (el) => el.scrollWidth > el.clientWidth + 4
    );
    if (hasOverflow) {
      await expect(nextBtn).toBeEnabled();
      await nextBtn.click();
      await page.waitForTimeout(350);
      const scrollAfterNext = await track.evaluate((el) => el.scrollLeft);
      expect(scrollAfterNext).toBeGreaterThan(0);

      await track.focus();
      await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(350);
    }

    const firstCategoryLink = track.locator("a").first();
    await expect(firstCategoryLink).toHaveAttribute("href", /^\/categories\//);
  });

  for (const vp of VIEWPORTS) {
    test(`Homepage renders cleanly in light and dark mode at ${vp.name}`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/", { waitUntil: "networkidle" });

      const overflowLight = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowLight).toBe(false);

      // Toggle dark mode
      await page.getByRole("button", { name: "Toggle theme" }).click();
      await expect(page.locator("html")).toHaveClass(/dark/);

      const overflowDark = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflowDark).toBe(false);
      expect(errors).toEqual([]);
    });
  }
});
