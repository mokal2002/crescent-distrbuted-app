import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Presentation-only process liveness check for Next.js container healthchecks.
// Authoritative backend & PostgreSQL readiness lives at NestJS /api/v1/health.
export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "crescent-frontend",
    timestamp: new Date().toISOString(),
  });
}
