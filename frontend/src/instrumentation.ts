export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }

  const { createLogger } = await import("@/lib/logger");
  createLogger("instrumentation").info("Crescent presentation frontend initialized");
}
