import { test, expect } from "@playwright/test";

const QA_PASS = process.env.QA_SEED_PASSWORD;

test.describe("Step 3: Freelancer Classification & Staff Skill Approval UI", () => {
  test("Provider creates FREELANCER staff, staff submits skill request, and provider approves", async ({
    page,
  }) => {
    test.skip(!QA_PASS, "QA_SEED_PASSWORD is required");
    const ts = Date.now();
    const staffEmail = `pw-freelancer-${ts}@crescent.local`;
    const staffName = `PW Freelancer ${ts}`;

    // 1. Provider logs in and adds a FREELANCER staff member
    await page.goto("/login");
    await page.fill("#email", "qa-provider-a@crescent.local");
    await page.fill("#password", QA_PASS!);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard**");

    await page.goto("/dashboard?tab=staff");
    await page.getByRole("tab", { name: "Add Staff" }).click();

    await page.fill("#st-name", staffName);
    await page.fill("#st-role", "Freelance IT Tech");
    await page.fill("#st-email", staffEmail);
    await page.fill("#st-pass", QA_PASS!);
    await page.selectOption("#st-type", "FREELANCER");
    await page.getByRole("button", { name: "Add Staff Member" }).click();

    await page.getByRole("tab", { name: "Manage Staff" }).click();
    await expect(page.locator(`text=${staffName}`).first()).toBeVisible();
    await expect(page.getByText("FREELANCER", { exact: true }).first()).toBeVisible();

    // Sign out provider
    await page.evaluate(async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    });

    // 2. Freelancer logs in and submits a skill request in Profile & Settings
    await page.goto("/login");
    await page.fill("#email", staffEmail);
    await page.fill("#password", QA_PASS!);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard**");

    await page.goto("/dashboard?tab=profile");
    await expect(page.locator("text=Staff Classification & Skills")).toBeVisible();
    await expect(page.locator("text=FREELANCER").first()).toBeVisible();

    await page.locator('label:has-text("Windows Troubleshooting") input[type="checkbox"]').check();
    await page.getByRole("button", { name: "Submit Skill Request" }).click();
    await expect(page.locator("text=PENDING").first()).toBeVisible();

    // Sign out freelancer
    await page.evaluate(async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    });

    // 3. Provider logs back in and approves the skill request
    await page.goto("/login");
    await page.fill("#email", "qa-provider-a@crescent.local");
    await page.fill("#password", QA_PASS!);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/dashboard**");

    await page.goto("/dashboard?tab=staff");
    await page.getByRole("tab", { name: /Skill Requests/i }).click();
    await expect(page.locator(`text=${staffName}`).first()).toBeVisible();
    await page.getByRole("button", { name: "Approve" }).first().click();
    await expect(page.locator("text=APPROVED").first()).toBeVisible();
  });
});
