import fs from "node:fs";
import path from "node:path";

/**
 * Crescent Permanent CI Architecture Guard (Phase 8 + Phase 9B Hardening).
 *
 * Enforces the non-negotiable architectural invariant:
 *   Next.js (frontend/) contains ZERO business logic, ZERO direct DB access,
 *   ZERO backend dependencies, ZERO backend secrets, and ZERO network path to PostgreSQL.
 *
 * Limitation note (Guard M):
 *   Static regex/AST-free scanning cannot reliably detect arbitrary semantic business
 *   calculations written purely with standard JavaScript/React primitives inside a
 *   component. Therefore, Crescent pairs these structural, entry-point, dependency,
 *   secret, and Docker network boundary guards with code review and integration tests.
 */

export const APPROVED_TRANSPARENT_PROXIES: ReadonlySet<string> = new Set<string>([]);
export const APPROVED_SERVER_ACTIONS: ReadonlySet<string> = new Set<string>([]);

export const PRESENTATION_SAFE_LIBS: ReadonlySet<string> = new Set<string>([
  "frontend/src/lib/address.ts",
  "frontend/src/lib/format.ts",
  "frontend/src/lib/location-client.ts",
  "frontend/src/lib/logger.ts",
  "frontend/src/lib/payments/razorpay-client.ts",
  "frontend/src/lib/pincode.ts",
  "frontend/src/lib/sanitize.ts",
  "frontend/src/lib/ssr-api.ts",
  "frontend/src/lib/utils.ts",
]);

const PROHIBITED_FRONTEND_PACKAGES = [
  "@prisma/client",
  "prisma",
  "@crescent/db",
  "bcryptjs",
  "jose",
  "nodemailer",
  "stripe",
  "fast-xml-parser",
  // Guard K: alternative database drivers & ORMs
  "pg",
  "postgres",
  "mysql2",
  "drizzle-orm",
  "typeorm",
  "sequelize",
  "knex",
  "better-sqlite3",
  "sqlite3",
  "mongodb",
  "mongoose",
  "@libsql/client",
];

const RESTRICTED_LIB_PATTERNS = [
  /@\/lib\/(auth|prisma|admin|entitlements|scheduling|storage|email|notifications-outbox|rate-limit|pagination|error-monitoring|validations|env)\b/,
  /@\/lib\/payments\/(payment-service|registry|types|gateways)/,
  /['"`](?:\.\.\/)+backend\//,
];

const PROHIBITED_DB_IMPORT_PATTERNS = [
  /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"`](@prisma\/client|@crescent\/db|pg|postgres|mysql2|drizzle-orm|typeorm|sequelize|knex|better-sqlite3|sqlite3|mongodb|mongoose|@libsql\/client)(?:\/[^'"`]*)?['"`]/,
  /['"`]@prisma\/client['"`]/,
  /['"`]@crescent\/db['"`]/,
  /\bnew\s+PrismaClient\b/,
];

const USE_SERVER_DIRECTIVE_PATTERN = /(?:^|\n)\s*['"]use server['"]\s*;?/;

const PROHIBITED_SECRET_ENV_PATTERNS = [
  /process\.env\.DATABASE_URL\b/,
  /process\.env\.AUTH_SECRET\b/,
  /process\.env\.TOTP_ENCRYPTION_KEY\b/,
  /process\.env\.STRIPE_SECRET_KEY\b/,
  /process\.env\.STRIPE_WEBHOOK_SECRET\b/,
  /process\.env\.RAZORPAY_KEY_SECRET\b/,
  /process\.env\.RAZORPAY_WEBHOOK_SECRET\b/,
  /process\.env\.SMTP_PASS\b/,
];

const PROHIBITED_COMPOSE_APP_KEYS = [
  "DATABASE_URL:",
  "AUTH_SECRET:",
  "TOTP_ENCRYPTION_KEY:",
  "STRIPE_SECRET_KEY:",
  "STRIPE_WEBHOOK_SECRET:",
  "RAZORPAY_KEY_SECRET:",
  "RAZORPAY_WEBHOOK_SECRET:",
  "SMTP_PASS:",
  "SMTP_USER:",
  "env_file:",
  "crescent_uploads:/app/storage",
  "staging_uploads:/app/storage",
];

const ROUTE_HANDLER_FILENAMES = new Set([
  "route.ts",
  "route.tsx",
  "route.js",
  "route.jsx",
  "route.mjs",
  "route.cjs",
]);

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function extractComposeTopBlock(yaml: string, section: string): string {
  const lines = yaml.split(/\r?\n/);
  const startIdx = lines.findIndex((l) => new RegExp(`^${section}:\\s*$`).test(l));
  if (startIdx < 0) return "";
  const collected: string[] = [];
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^[a-zA-Z0-9_-]+:\s*$/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join("\n");
}

function extractComposeServiceBlock(yaml: string, serviceName: string): string {
  const lines = yaml.split(/\r?\n/);
  const startIdx = lines.findIndex((l) => new RegExp(`^  ${serviceName}:\\s*$`).test(l));
  if (startIdx < 0) return "";
  const collected: string[] = [];
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^  [a-zA-Z0-9_-]+:\s*$/.test(line) || /^[a-zA-Z0-9_-]+:\s*$/.test(line)) {
      break;
    }
    collected.push(line);
  }
  return collected.join("\n");
}

function extractServiceNetworks(serviceBlock: string): string[] {
  const lines = serviceBlock.split(/\r?\n/);
  const netIdx = lines.findIndex((l) => /^\s{4}networks:\s*$/.test(l));
  if (netIdx < 0) return [];
  const nets: string[] = [];
  for (let i = netIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s{0,4}[a-zA-Z0-9_-]+:/.test(line)) break;
    const match = /^\s{6}-\s+([a-zA-Z0-9_-]+)\s*$/.exec(line);
    if (match) nets.push(match[1]);
  }
  return nets;
}

function checkComposeNetworkBoundary(
  composeFile: string,
  yaml: string,
  names: { postgres: string; app: string; api: string; worker: string; proxy: string }
): string[] {
  const violations: string[] = [];
  const pgBlock = extractComposeServiceBlock(yaml, names.postgres);
  const appBlock = extractComposeServiceBlock(yaml, names.app);
  const apiBlock = extractComposeServiceBlock(yaml, names.api);
  const workerBlock = extractComposeServiceBlock(yaml, names.worker);
  const proxyBlock = extractComposeServiceBlock(yaml, names.proxy);

  // Only enforce network topology if any service in this compose file declares networks or top-level networks exist
  const networksSection = extractComposeTopBlock(yaml, "networks");
  if (!pgBlock && !appBlock) return violations;

  const pgNets = extractServiceNetworks(pgBlock);
  const appNets = extractServiceNetworks(appBlock);
  const apiNets = extractServiceNetworks(apiBlock);
  const workerNets = extractServiceNetworks(workerBlock);
  const proxyNets = extractServiceNetworks(proxyBlock);

  if (!networksSection.includes("crescent_backend:")) {
    violations.push(`[Guard L] ${composeFile} must define isolated 'crescent_backend' network`);
  } else if (composeFile === "docker-compose.yml") {
    const backendDef = extractComposeServiceBlock(networksSection, "crescent_backend");
    if (!/internal:\s*true/.test(backendDef)) {
      violations.push(`[Guard L] ${composeFile} 'crescent_backend' network must set 'internal: true'`);
    }
  }

  if (pgBlock) {
    if (pgNets.length === 0 || pgNets.some((n) => n !== "crescent_backend")) {
      violations.push(
        `[Guard L] ${composeFile} (${names.postgres}) must attach ONLY to 'crescent_backend' (got: ${pgNets.join(", ") || "none"})`
      );
    }
  }

  if (appBlock) {
    if (appNets.includes("crescent_backend") || appNets.includes("crescent_internal")) {
      violations.push(`[Guard L] ${composeFile} (${names.app}) must NOT attach to backend DB network`);
    }
    const sharedWithPg = appNets.filter((n) => pgNets.includes(n));
    if (sharedWithPg.length > 0 || (appNets.length === 0 && pgNets.length === 0)) {
      violations.push(`[Guard L] ${composeFile} (${names.app}) must not share a Docker network with ${names.postgres}`);
    }
  }

  if (proxyBlock) {
    if (proxyNets.includes("crescent_backend") || proxyNets.includes("crescent_internal")) {
      violations.push(`[Guard L] ${composeFile} (${names.proxy}) must NOT attach to backend DB network`);
    }
    const sharedWithPg = proxyNets.filter((n) => pgNets.includes(n));
    if (sharedWithPg.length > 0) {
      violations.push(`[Guard L] ${composeFile} (${names.proxy}) must not share a Docker network with ${names.postgres}`);
    }
  }

  if (apiBlock) {
    if (!apiNets.includes("crescent_frontend") || !apiNets.includes("crescent_backend")) {
      violations.push(
        `[Guard L] ${composeFile} (${names.api}) must attach to both 'crescent_frontend' and 'crescent_backend'`
      );
    }
  }

  if (workerBlock) {
    if (!workerNets.includes("crescent_backend")) {
      violations.push(`[Guard L] ${composeFile} (${names.worker}) must attach to 'crescent_backend'`);
    }
    if (workerNets.includes("crescent_frontend")) {
      violations.push(`[Guard L] ${composeFile} (${names.worker}) must NOT attach to 'crescent_frontend'`);
    }
  }

  return violations;
}

export function checkArchitecture(
  repoRoot: string,
  approvedProxies: ReadonlySet<string> = APPROVED_TRANSPARENT_PROXIES,
  approvedServerActions: ReadonlySet<string> = APPROVED_SERVER_ACTIONS
): string[] {
  const violations: string[] = [];

  // Guard A & Guard I: Zero Next.js API routes (App Router & Pages Router, TS & JS)
  const routeRoots = [
    path.join(repoRoot, "frontend", "src", "app"),
    path.join(repoRoot, "frontend", "app"),
  ];
  for (const root of routeRoots) {
    for (const file of walkFiles(root)) {
      if (!ROUTE_HANDLER_FILENAMES.has(path.basename(file))) continue;
      const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
      if (!approvedProxies.has(rel)) {
        violations.push(`[Guard A/I] Unapproved Next.js API route handler: ${rel}`);
      } else {
        const content = fs.readFileSync(file, "utf8");
        if (/\b(prisma|requireAuth|requireAdmin|requireRole|zod)\b/.test(content)) {
          violations.push(`[Guard E] Approved proxy contains business/auth/DB logic: ${rel}`);
        }
      }
    }
  }

  const pagesApiRoots = [
    path.join(repoRoot, "frontend", "src", "pages", "api"),
    path.join(repoRoot, "frontend", "pages", "api"),
  ];
  for (const root of pagesApiRoots) {
    for (const file of walkFiles(root)) {
      if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) continue;
      const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
      violations.push(`[Guard I] Prohibited Pages Router API route: ${rel}`);
    }
  }

  // Guard B, C, D, J, K, M: Scan frontend/src/** and frontend/app/**
  const scanRoots = [
    path.join(repoRoot, "frontend", "src"),
    path.join(repoRoot, "frontend", "app"),
  ];
  const seenFiles = new Set<string>();
  for (const scanRoot of scanRoots) {
    for (const file of walkFiles(scanRoot)) {
      if (seenFiles.has(file)) continue;
      seenFiles.add(file);
      if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) continue;
      const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
      const content = fs.readFileSync(file, "utf8");

      for (const pat of PROHIBITED_DB_IMPORT_PATTERNS) {
        if (pat.test(content)) {
          violations.push(`[Guard B/K] Prohibited Prisma/DB driver reference (${pat}) in ${rel}`);
        }
      }
      for (const pat of RESTRICTED_LIB_PATTERNS) {
        if (pat.test(content)) {
          violations.push(`[Guard C] Prohibited backend module import (${pat}) in ${rel}`);
        }
      }
      for (const pat of PROHIBITED_SECRET_ENV_PATTERNS) {
        if (pat.test(content)) {
          violations.push(`[Guard D] Prohibited backend secret env reference (${pat}) in ${rel}`);
        }
      }
      if (USE_SERVER_DIRECTIVE_PATTERN.test(content) && !approvedServerActions.has(rel)) {
        violations.push(`[Guard J] Prohibited "use server" Server Action directive in ${rel}`);
      }
    }
  }

  // Guard F & Guard K: Dependency boundary in frontend/package.json
  const pkgPath = path.join(repoRoot, "frontend", "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    for (const dep of PROHIBITED_FRONTEND_PACKAGES) {
      if (dep in allDeps) {
        violations.push(`[Guard F/K] Prohibited backend/DB package in frontend/package.json: ${dep}`);
      }
    }
  }

  // Guard D & Guard L: Docker Compose secret, volume, and network isolation
  const composeTargets = [
    {
      file: "docker-compose.yml",
      names: { postgres: "postgres", app: "app", api: "api", worker: "worker", proxy: "proxy" },
    },
    {
      file: "docker-compose.staging.yml",
      names: {
        postgres: "postgres-staging",
        app: "app-staging",
        api: "api-staging",
        worker: "worker-staging",
        proxy: "proxy-staging",
      },
    },
  ];

  for (const target of composeTargets) {
    const full = path.join(repoRoot, target.file);
    if (!fs.existsSync(full)) continue;
    const yaml = fs.readFileSync(full, "utf8");
    const appBlock = extractComposeServiceBlock(yaml, target.names.app);
    for (const key of PROHIBITED_COMPOSE_APP_KEYS) {
      if (appBlock.includes(key)) {
        violations.push(
          `[Guard D] Prohibited backend config '${key}' in ${target.file} (${target.names.app})`
        );
      }
    }
    violations.push(...checkComposeNetworkBoundary(target.file, yaml, target.names));
  }

  return violations;
}

if (require.main === module) {
  const repoRoot = path.resolve(__dirname, "../..");
  const violations = checkArchitecture(repoRoot);
  if (violations.length > 0) {
    console.error("ARCHITECTURE GUARD FAILED:");
    for (const v of violations) {
      console.error(` - ${v}`);
    }
    process.exit(1);
  }
  console.log(
    "[PASS] Architecture Guard: zero Next.js API routes/Server Actions, zero Prisma/DB drivers/backend imports, zero frontend secrets, isolated Docker networks."
  );
}
