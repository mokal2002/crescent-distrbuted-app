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

  // 4. Frontend SSR page served by Next.js through Nginx
  const homeRes = await fetch(`${BASE}/`);
  assert.equal(homeRes.status, 200, `Expected 200 from Next.js SSR / via Nginx, got ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("<html") || homeHtml.includes("<!DOCTYPE html"), "Expected HTML response from Next.js /");
  console.log(`[PASS] GET ${BASE}/ -> 200 (Next.js SSR via Nginx)`);

  // 5. Phase 2/3: /api/health through Nginx must reach NestJS /api/v1/health
  const healthRes = await fetch(`${BASE}/api/health`);
  assert.equal(healthRes.status, 200, `Expected 200 from /api/health via Nginx, got ${healthRes.status}`);
  const healthJson = (await healthRes.json()) as { status?: string; service?: string; database?: string };
  assert.equal(healthJson.status, "ok");
  assert.equal(healthJson.service, "crescent-api", `Expected /api/health to reach NestJS (crescent-api), got ${JSON.stringify(healthJson)}`);
  assert.equal(healthJson.database, "connected");
  console.log(`[PASS] GET ${BASE}/api/health -> 200 (service=${healthJson.service}, database=${healthJson.database})`);

  // 6. Phase 2/3: Legacy Next.js /api/admin/system/revalidate is removed
  const revalidateRes = await fetch(`${BASE}/api/admin/system/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: new URL(BASE).origin },
    body: JSON.stringify({}),
  });
  assert.equal(revalidateRes.status, 404, `Expected 404 for removed /api/admin/system/revalidate, got ${revalidateRes.status}`);
  console.log(`[PASS] POST ${BASE}/api/admin/system/revalidate -> 404 (legacy endpoint removed)`);

  // 7. Phase 3 static boundary assertions: no Next.js auth or health route handlers, no @/lib/auth in UI/SSR
  const repoRoot = path.resolve(process.cwd());
  const removedPaths = [
    "frontend/src/app/api/admin/system/revalidate/route.ts",
    "frontend/src/app/api/health/route.ts",
    "frontend/src/app/api/auth/register/route.ts",
    "frontend/src/app/api/auth/login/route.ts",
    "frontend/src/app/api/auth/logout/route.ts",
    "frontend/src/app/api/auth/me/route.ts",
    "frontend/src/app/api/auth/change-password/route.ts",
    "frontend/src/app/api/auth/forgot-password/route.ts",
    "frontend/src/app/api/auth/sessions/route.ts",
  ];
  for (const rel of removedPaths) {
    assert.equal(fs.existsSync(path.join(repoRoot, rel)), false, `Legacy route must not exist: ${rel}`);
  }

  const frontendSrc = path.join(repoRoot, "frontend", "src");
  for (const filePath of walkTsFiles(frontendSrc)) {
    const rel = path.relative(repoRoot, filePath).replace(/\\/g, "/");
    if (rel.startsWith("frontend/src/app/api/") || rel.startsWith("frontend/src/lib/")) continue;
    const contents = fs.readFileSync(filePath, "utf8");
    assert.equal(/@\/lib\/auth/.test(contents), false, `Presentation/SSR file must not import @/lib/auth: ${rel}`);
  }
  console.log("[PASS] Static Phase 3 checks: legacy auth/health/revalidate routes removed & 0 @/lib/auth imports in UI/SSR");

  console.log("ROUTING VERIFICATION PASSED: /api/*, /api/auth/*, and /api/health reach NestJS through Nginx.");
}

main().catch((err) => {
  console.error("[FAIL] Routing verification failed:", err);
  process.exit(1);
});
