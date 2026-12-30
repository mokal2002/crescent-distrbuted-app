import fs from "node:fs";
import path from "node:path";

export const APPROVED_TRANSPARENT_PROXIES: ReadonlySet<string> = new Set<string>([]);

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
];

const RESTRICTED_LIB_PATTERNS = [
  /@\/lib\/(auth|prisma|admin|entitlements|scheduling|storage|email|notifications-outbox|rate-limit|pagination|error-monitoring|validations|env)\b/,
  /@\/lib\/payments\/(payment-service|registry|types|gateways)/,
  /['"`](?:\.\.\/)+backend\//,
];

const PROHIBITED_PRISMA_PATTERNS = [
  /['"`]@prisma\/client['"`]/,
  /['"`]@crescent\/db['"`]/,
  /\bnew\s+PrismaClient\b/,
];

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

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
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

export function checkArchitecture(
  repoRoot: string,
  approvedProxies: ReadonlySet<string> = APPROVED_TRANSPARENT_PROXIES
): string[] {
  const violations: string[] = [];

  // Guard A: Zero Next.js API business routes
  const apiDir = path.join(repoRoot, "frontend", "src", "app", "api");
  for (const file of walkFiles(apiDir)) {
    if (path.basename(file) !== "route.ts") continue;
    const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
    if (!approvedProxies.has(rel)) {
      violations.push(`[Guard A] Unapproved Next.js API route handler: ${rel}`);
    } else {
      const content = fs.readFileSync(file, "utf8");
      if (/\b(prisma|requireAuth|requireAdmin|requireRole|zod)\b/.test(content)) {
        violations.push(`[Guard E] Approved proxy contains business/auth/DB logic: ${rel}`);
      }
    }
  }

  // Guard B, C, D (runtime): Scan frontend/src/**
  const frontendSrc = path.join(repoRoot, "frontend", "src");
  for (const file of walkFiles(frontendSrc)) {
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file)) continue;
    const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf8");

    for (const pat of PROHIBITED_PRISMA_PATTERNS) {
      if (pat.test(content)) {
        violations.push(`[Guard B] Prohibited Prisma/DB reference (${pat}) in ${rel}`);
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
  }

  // Guard F: Dependency boundary in frontend/package.json
  const pkgPath = path.join(repoRoot, "frontend", "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    for (const dep of PROHIBITED_FRONTEND_PACKAGES) {
      if (dep in allDeps) {
        violations.push(`[Guard F] Prohibited backend package in frontend/package.json: ${dep}`);
      }
    }
  }

  // Guard D (Docker Compose): Secret & storage isolation on app / app-staging
  for (const [composeFile, serviceName] of [
    ["docker-compose.yml", "app"],
    ["docker-compose.staging.yml", "app-staging"],
  ] as const) {
    const full = path.join(repoRoot, composeFile);
    if (!fs.existsSync(full)) continue;
    const block = extractComposeServiceBlock(fs.readFileSync(full, "utf8"), serviceName);
    for (const key of PROHIBITED_COMPOSE_APP_KEYS) {
      if (block.includes(key)) {
        violations.push(`[Guard D] Prohibited backend config '${key}' in ${composeFile} (${serviceName})`);
      }
    }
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
  console.log("[PASS] Architecture Guard: zero Next.js API routes, zero Prisma/backend imports, zero frontend secrets.");
}
