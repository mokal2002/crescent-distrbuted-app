import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.QA_BASE_URL || process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

function walkTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  // 1. NestJS-only endpoint (/api/skills has no Next.js route handler; Next.js returns 404)
  const skillsRes = await fetch(`${BASE}/api/skills`);
  assert.equal(skillsRes.status, 200, `Expected 200 from NestJS /api/skills via Nginx, got ${skillsRes.status}`);
  const skillsJson = (await skillsRes.json()) as { skills?: unknown };
  assert.ok(Array.isArray(skillsJson.skills), "Expected { skills: [] } payload from NestJS SkillsController");
  console.log(`[PASS] GET ${BASE}/api/skills -> 200 (NestJS SkillsController, ${skillsJson.skills.length} skills)`);

  // 2. OriginGuard enforcement on /api/auth/login (NestJS returns 403 Missing request origin.; Next.js has no OriginGuard)
  const originRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "routing-check@crescent.local", password: "invalid" }),
  });
  assert.equal(originRes.status, 403, `Expected 403 from NestJS OriginGuard without Origin header, got ${originRes.status}`);
  const originJson = (await originRes.json()) as { error?: string };
  assert.equal(originJson.error, "Missing request origin.", `Unexpected OriginGuard error payload: ${JSON.stringify(originJson)}`);
  console.log(`[PASS] POST ${BASE}/api/auth/login (no Origin) -> 403 (${originJson.error}; NestJS OriginGuard)`);

  // 3. /api/auth/me unauthenticated contract via Nginx -> NestJS
  const meRes = await fetch(`${BASE}/api/auth/me`);
  assert.equal(meRes.status, 401, `Expected 401 from /api/auth/me, got ${meRes.status}`);
  const meJson = (await meRes.json()) as { user?: unknown };
  assert.equal(meJson.user, null, `Expected { user: null } from /api/auth/me, got ${JSON.stringify(meJson)}`);
  console.log(`[PASS] GET ${BASE}/api/auth/me -> 401 ({ user: null }; NestJS AuthController)`);

  // 4. Phase 4 & 5 endpoints through Nginx reach NestJS
  const categoriesRes = await fetch(`${BASE}/api/categories`);
  assert.equal(categoriesRes.status, 200);
  const servicesRes = await fetch(`${BASE}/api/services`);
  assert.equal(servicesRes.status, 200);
  const offersRes = await fetch(`${BASE}/api/offers`);
  assert.equal(offersRes.status, 200);
  const addressesUnauthRes = await fetch(`${BASE}/api/addresses`);
  assert.equal(addressesUnauthRes.status, 401);
  const reviewsRes = await fetch(`${BASE}/api/reviews`);
  assert.equal(reviewsRes.status, 200);
  const bookingsUnauthRes = await fetch(`${BASE}/api/bookings`);
  assert.equal(bookingsUnauthRes.status, 401);
  const notificationsUnauthRes = await fetch(`${BASE}/api/notifications`);
  assert.equal(notificationsUnauthRes.status, 401);
  const messagesUnauthRes = await fetch(`${BASE}/api/messages`);
  assert.equal(messagesUnauthRes.status, 401);
  const assignSettingsUnauthRes = await fetch(`${BASE}/api/provider/assignment-settings`);
  assert.equal(assignSettingsUnauthRes.status, 401);
  const travelSettingsUnauthRes = await fetch(`${BASE}/api/provider/travel-settings`);
  assert.equal(travelSettingsUnauthRes.status, 401);
  const uploadUnauthRes = await fetch(`${BASE}/api/upload`, {
    method: "POST",
    headers: { Origin: new URL(BASE).origin },
  });
  assert.equal(uploadUnauthRes.status, 401);
  const payCheckoutUnauthRes = await fetch(`${BASE}/api/payments/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: new URL(BASE).origin },
    body: JSON.stringify({ bookingId: "nonexistent" }),
  });
  assert.equal(payCheckoutUnauthRes.status, 401);
  const payStatusUnauthRes = await fetch(`${BASE}/api/payments/status?transactionId=nonexistent`);
  assert.equal(payStatusUnauthRes.status, 401);
  const payoutsUnauthRes = await fetch(`${BASE}/api/payouts`);
  assert.equal(payoutsUnauthRes.status, 401);
  const refundUnauthRes = await fetch(`${BASE}/api/refunds/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: new URL(BASE).origin },
    body: JSON.stringify({}),
  });
  assert.equal(refundUnauthRes.status, 401);

  // Webhook raw-body & signature header forwarding through Nginx -> NestJS (no Origin header required; signature rejected)
  const webhookStripeRes = await fetch(`${BASE}/api/payments/webhook/stripe`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": "t=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000",
    },
    body: '{"id":"evt_routing_test","type":"checkout.session.completed"}',
  });
  assert.ok(
    webhookStripeRes.status === 400 || webhookStripeRes.status === 503,
    `Expected 400/503 from NestJS Stripe webhook verification via Nginx, got ${webhookStripeRes.status}`
  );
  const webhookRzpRes = await fetch(`${BASE}/api/payments/webhook/razorpay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-razorpay-signature": "invalid-signature",
    },
    body: '{"event":"payment.captured"}',
  });
  assert.ok(
    webhookRzpRes.status === 400 || webhookRzpRes.status === 503,
    `Expected 400/503 from NestJS Razorpay webhook verification via Nginx, got ${webhookRzpRes.status}`
  );
  console.log("[PASS] Phase 4-6 endpoints & webhooks (/api/payments/*, /api/payouts, /api/refunds/request) -> NestJS via Nginx");

  // 4b. Phase 7 admin endpoints through Nginx reach NestJS (unauthenticated -> 401)
  for (const adminPath of [
    "/api/admin/overview",
    "/api/admin/finance",
    "/api/admin/refunds",
    "/api/admin/reports",
    "/api/admin/settings",
    "/api/admin/system",
  ]) {
    const res = await fetch(`${BASE}${adminPath}`);
    assert.equal(res.status, 401, `Expected 401 from ${adminPath} via Nginx, got ${res.status}`);
  }
  console.log("[PASS] Phase 7 admin endpoints (/api/admin/{overview,finance,refunds,reports,settings,system}) -> 401 via Nginx");

  // 5. Frontend SSR page served by Next.js through Nginx
  const homeRes = await fetch(`${BASE}/`);
  assert.equal(homeRes.status, 200, `Expected 200 from Next.js SSR / via Nginx, got ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("<html") || homeHtml.includes("<!DOCTYPE html"), "Expected HTML response from Next.js /");
  console.log(`[PASS] GET ${BASE}/ -> 200 (Next.js SSR via Nginx)`);

  // 6. Phase 2/3: /api/health through Nginx must reach NestJS /api/v1/health
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, `Expected 200 from /api/health via Nginx, got ${healthRes.status}`);
  const healthJson = (await healthRes.json()) as { status?: string; service?: string; database?: string };
  assert.equal(healthJson.status, "ok");
  assert.equal(healthJson.service, "crescent-api", `Expected /api/health to reach NestJS (crescent-api), got ${JSON.stringify(healthJson)}`);
  assert.equal(healthJson.database, "connected");
  console.log(`[PASS] GET ${BASE}/api/health -> 200 (service=${healthJson.service}, database=${healthJson.database})`);

  // 7. Static boundary assertions (Phases 2-7): zero Next.js API routes & zero admin/payment/scheduling backend libs
  const repoRoot = path.resolve(process.cwd());
  const apiDir = path.join(repoRoot, "frontend", "src", "app", "api");
  const remainingApiRoutes = walkTsFiles(apiDir).filter((f) => path.basename(f) === "route.ts");
  assert.equal(
    remainingApiRoutes.length,
    0,
    `Expected 0 route.ts files in frontend/src/app/api, found: ${remainingApiRoutes.join(", ")}`
  );

  const removedLibs = [
    "frontend/src/lib/admin.ts",
    "frontend/src/lib/entitlements.ts",
    "frontend/src/lib/scheduling.ts",
    "frontend/src/lib/storage.ts",
    "frontend/src/lib/payments/payment-service.ts",
    "frontend/src/lib/payments/registry.ts",
    "frontend/src/lib/payments/types.ts",
    "frontend/src/lib/payments/gateways",
  ];
  for (const rel of removedLibs) {
    assert.equal(fs.existsSync(path.join(repoRoot, rel)), false, `Legacy backend lib must not exist: ${rel}`);
  }

  const frontendSrc = path.join(repoRoot, "frontend", "src");
  for (const filePath of walkTsFiles(frontendSrc)) {
    const rel = path.relative(repoRoot, filePath).replace(/\\/g, "/");
    const contents = fs.readFileSync(filePath, "utf8");
    assert.equal(
      /\b(buildAddressSnapshot|normalizePinCodes|getEffectiveServicePinCodes|isServiceAvailableInPinCode|validateSchedulingRules|getExistingBookingWindow|saveUploadedFile|requireAdmin|requireSuperAdmin|logAdminAction|roundMoney)\b/.test(
        contents
      ),
      false,
      `Frontend must not retain removed backend domain logic: ${rel}`
    );
    if (rel.startsWith("frontend/src/lib/")) continue;
    assert.equal(/@\/lib\/(auth|admin|entitlements|storage|scheduling)/.test(contents), false, `Presentation/SSR file must not import backend lib: ${rel}`);
    assert.equal(
      /@\/lib\/payments\/(payment-service|registry|types|gateways)/.test(contents),
      false,
      `Presentation/SSR file must not import backend payment module: ${rel}`
    );
  }
  console.log("[PASS] Static Phase 7 checks: 0 Next.js route.ts files remain & 0 backend admin/payment/scheduling libs in frontend");

  console.log("ROUTING VERIFICATION PASSED: All API routes reach NestJS through Nginx.");
}

main().catch((err) => {
  console.error("[FAIL] Routing verification failed:", err);
  process.exit(1);
});
