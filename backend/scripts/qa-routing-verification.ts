import assert from "node:assert/strict";

const BASE = (process.env.QA_BASE_URL || process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

async function main() {
  // 1. NestJS-only endpoint (/api/skills has no Next.js route handler; Next.js returns 404)
  const skillsRes = await fetch(`${BASE}/api/skills`);
  assert.equal(skillsRes.status, 200, `Expected 200 from NestJS /api/skills via Nginx, got ${skillsRes.status}`);
  const skillsJson = (await skillsRes.json()) as { skills?: unknown };
  assert.ok(Array.isArray(skillsJson.skills), "Expected { skills: [] } payload from NestJS SkillsController");
  console.log(`[PASS] GET ${BASE}/api/skills -> 200 (NestJS SkillsController, ${skillsJson.skills.length} skills)`);

  // 2. OriginGuard enforcement on /api/auth/login (NestJS returns 403 Missing request origin; Next.js has no OriginGuard)
  const originRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "routing-check@crescent.local", password: "invalid" }),
  });
  assert.equal(originRes.status, 403, `Expected 403 from NestJS OriginGuard without Origin header, got ${originRes.status}`);
  const originJson = (await originRes.json()) as { error?: string };
  assert.equal(originJson.error, "Missing request origin.", `Unexpected OriginGuard error payload: ${JSON.stringify(originJson)}`);
  console.log(`[PASS] POST ${BASE}/api/auth/login (no Origin) -> 403 (${originJson.error}; NestJS OriginGuard)`);

  // 3. Frontend SSR page served by Next.js through Nginx
  const homeRes = await fetch(`${BASE}/`);
  assert.equal(homeRes.status, 200, `Expected 200 from Next.js SSR / via Nginx, got ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("<html") || homeHtml.includes("<!DOCTYPE html"), "Expected HTML response from Next.js /");
  console.log(`[PASS] GET ${BASE}/ -> 200 (Next.js SSR via Nginx)`);

  // 4. Documented Phase 2 exception: /api/health still routes to Next.js until Phase 2
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, `Expected 200 from /api/health, got ${healthRes.status}`);
  const healthJson = (await healthRes.json()) as { status?: string; service?: string };
  assert.equal(healthJson.status, "ok");
  console.log(`[INFO] GET ${BASE}/api/health -> 200 (service=${healthJson.service ?? "nextjs-phase2-exception"})`);

  console.log("ROUTING VERIFICATION PASSED: /api/* reaches NestJS through Nginx.");
}

main().catch((err) => {
  console.error("[FAIL] Routing verification failed:", err);
  process.exit(1);
});
