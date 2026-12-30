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

function runFixture(name: string, files: Record<string, string>, fn: (dir: string) => void) {
  const dir = makeFixture(files);
  try {
    fn(dir);
    console.log(`[PASS] ${name}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function main() {
  // 1. Clean presentation-only component passes
  runFixture(
    "Fixture 1: Clean presentation-only component passes",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3", react: "19.3.1" } }),
      "frontend/src/components/hello.tsx": `"use client"; export function Hello() { return <div>Hello</div>; }`,
    },
    (dir) => assert.deepEqual(checkArchitecture(dir), [])
  );

  // 2. New pages/api route fails
  runFixture(
    "Fixture 2: New pages/api route fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/pages/api/legacy.ts": `export default function handler(req: unknown, res: { json: (v: unknown) => void }) { res.json({ ok: true }); }`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard I]")), `Expected Guard I failure, got: ${v}`);
    }
  );

  // 3. New App Router route handler fails
  runFixture(
    "Fixture 3: New App Router route handler fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/app/api/shadow/route.ts": `export async function GET() { return Response.json({ ok: true }); }`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard A/I]")), `Expected Guard A/I failure, got: ${v}`);
    }
  );

  // 4. "use server" business action fails
  runFixture(
    "Fixture 4: 'use server' business action fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/app/actions/booking.ts": `"use server";\nexport async function createBookingAction() { return { ok: true }; }`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard J]")), `Expected Guard J failure, got: ${v}`);
    }
  );

  // 5. Direct pg or postgres import fails
  runFixture(
    "Fixture 5: Direct pg/postgres import fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/app/page.tsx": `import { Pool } from "pg"; export default function Page() { return null; }`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard B/K]")), `Expected Guard B/K failure, got: ${v}`);
    }
  );

  // 6. Dynamic database-driver import fails
  runFixture(
    "Fixture 6: Dynamic database-driver import fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/lib/bad-dyn.ts": `export async function loadDb() { return await import("drizzle-orm"); }`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard B/K]")), `Expected Guard B/K failure, got: ${v}`);
    }
  );

  // 7. Database package added to frontend dependencies fails
  runFixture(
    "Fixture 7: Database package in frontend dependencies fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3", pg: "^8.13.0" } }),
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard F/K]")), `Expected Guard F/K failure, got: ${v}`);
    }
  );

  // 8. Frontend secret environment reference fails
  runFixture(
    "Fixture 8: Frontend secret env reference fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/lib/bad.ts": `export const db = process.env.DATABASE_URL;`,
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard D]")), `Expected Guard D failure, got: ${v}`);
    }
  );

  // 9. Incorrect Compose database network membership fails
  runFixture(
    "Fixture 9: Incorrect Compose database network membership fails",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "docker-compose.yml": [
        "services:",
        "  postgres:",
        "    image: postgres:16-alpine",
        "    networks:",
        "      - crescent_backend",
        "  app:",
        "    image: node:22-alpine",
        "    networks:",
        "      - crescent_frontend",
        "      - crescent_backend",
        "  api:",
        "    image: node:22-alpine",
        "    networks:",
        "      - crescent_frontend",
        "      - crescent_backend",
        "networks:",
        "  crescent_frontend:",
        "    driver: bridge",
        "  crescent_backend:",
        "    driver: bridge",
        "    internal: true",
      ].join("\n"),
    },
    (dir) => {
      const v = checkArchitecture(dir);
      assert.ok(v.some((m) => m.includes("[Guard L]")), `Expected Guard L failure, got: ${v}`);
    }
  );

  // 10. Valid backend-only Prisma imports pass
  runFixture(
    "Fixture 10: Valid backend-only Prisma imports pass",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/app/page.tsx": `export default function Page() { return <main>Crescent</main>; }`,
      "backend/api/src/prisma.service.ts": `import { PrismaClient } from "@prisma/client"; export class PrismaService extends PrismaClient {}`,
    },
    (dir) => assert.deepEqual(checkArchitecture(dir), [])
  );

  // 11. Valid Razorpay browser SDK loader passes
  runFixture(
    "Fixture 11: Valid Razorpay browser SDK loader passes",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/lib/payments/razorpay-client.ts": `"use client";\nexport function openCheckout(orderId: string) { return { orderId }; }`,
    },
    (dir) => assert.deepEqual(checkArchitecture(dir), [])
  );

  // 12. Valid SSR REST request to NestJS passes
  runFixture(
    "Fixture 12: Valid SSR REST request to NestJS passes",
    {
      "frontend/package.json": JSON.stringify({ dependencies: { next: "16.5.3" } }),
      "frontend/src/lib/ssr-api.ts": `export async function getMe(cookie: string) { return fetch(process.env.API_INTERNAL_URL + "/api/v1/auth/me", { headers: { Cookie: cookie } }); }`,
    },
    (dir) => assert.deepEqual(checkArchitecture(dir), [])
  );

  console.log("ARCHITECTURE GUARD TESTS PASSED (12/12 fixtures).");
}

main();
