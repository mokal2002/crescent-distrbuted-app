import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkArchitecture } from "./architecture-guard";

function makeFixture(files: Record<string, string>): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crescent-arch-guard-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return tmp;
}

function main() {
  // 1. Clean presentation-only fixture must PASS
  const cleanDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3", react: "19.3.1" } }),
    "frontend/src/components/hello.tsx": `export function Hello() { return <div>Hello</div>; }`,
  });
  assert.deepEqual(checkArchitecture(cleanDir), []);
  fs.rmSync(cleanDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 1: Clean presentation-only component passes");

  // 2. Direct Prisma import must FAIL
  const prismaDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
    "frontend/src/app/page.tsx": `import { PrismaClient } from "@prisma/client"; export default function Page() { return null; }`,
  });
  const prismaViolations = checkArchitecture(prismaDir);
  assert.ok(prismaViolations.some((v) => v.includes("[Guard B]")), `Expected Guard B failure, got: ${prismaViolations}`);
  fs.rmSync(prismaDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 2: Direct Prisma import fails");

  // 3. Secret env reference in frontend runtime must FAIL
  const secretDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
    "frontend/src/lib/bad.ts": `export const db = process.env.DATABASE_URL;`,
  });
  const secretViolations = checkArchitecture(secretDir);
  assert.ok(secretViolations.some((v) => v.includes("[Guard D]")), `Expected Guard D failure, got: ${secretViolations}`);
  fs.rmSync(secretDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 3: Secret env reference fails");

  // 4. Unapproved Next.js API route must FAIL
  const routeDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
    "frontend/src/app/api/shadow/route.ts": `export async function GET() { return Response.json({ ok: true }); }`,
  });
  const routeViolations = checkArchitecture(routeDir);
  assert.ok(routeViolations.some((v) => v.includes("[Guard A]")), `Expected Guard A failure, got: ${routeViolations}`);
  fs.rmSync(routeDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 4: Unapproved Next.js API route fails");

  // 5. Backend payment gateway import must FAIL
  const gatewayDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
    "frontend/src/components/pay.tsx": `import { StripeGateway } from "@/lib/payments/gateways/stripe-gateway";`,
  });
  const gwViolations = checkArchitecture(gatewayDir);
  assert.ok(gwViolations.some((v) => v.includes("[Guard C]")), `Expected Guard C failure, got: ${gwViolations}`);
  fs.rmSync(gatewayDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 5: Backend gateway import fails");

  // 6. Prohibited frontend/package.json dependency must FAIL
  const pkgDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { "@prisma/client": "^6.19.3" } }),
  });
  const pkgViolations = checkArchitecture(pkgDir);
  assert.ok(pkgViolations.some((v) => v.includes("[Guard F]")), `Expected Guard F failure, got: ${pkgViolations}`);
  fs.rmSync(pkgDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 6: Prohibited package.json dependency fails");

  // 7. Approved transparent proxy passes
  const proxyDir = makeFixture({
    "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
    "frontend/src/app/api/proxy/route.ts": `export async function GET(req: Request) { return fetch("http://api:4000/api/v1/ping"); }`,
  });
  assert.deepEqual(
    checkArchitecture(proxyDir, new Set(["frontend/src/app/api/proxy/route.ts"])),
    []
  );
  fs.rmSync(proxyDir, { recursive: true, force: true });
  console.log("[PASS] Fixture 7: Approved transparent proxy passes");

  console.log("ARCHITECTURE GUARD TESTS PASSED (7/7 fixtures).");
}

main();
