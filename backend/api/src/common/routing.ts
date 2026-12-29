export interface GeoCoordinates {
  lat: number;
  lon: number;
}

export interface RouteEstimateResult {
  durationMinutes: number | null;
  usedFallback: boolean;
  cached: boolean;
  reason?: string;
}

export type TestRoutingResolver = (
  from: GeoCoordinates,
  to: GeoCoordinates
) => Promise<number | null> | number | null;

const CACHE_TTL_MS = 15 * 60_000;
const MAX_CACHE_SIZE = 2000;
const routeCache = new Map<
  string,
  { durationMinutes: number; expiresAt: number }
>();

let testRoutingResolver: TestRoutingResolver | null = null;

/**
 * Registers a deterministic routing resolver for automated tests.
 * Pass null to restore normal ROUTING_PROVIDER_URL behavior.
 */
export function setTestRoutingResolver(resolver: TestRoutingResolver | null): void {
  testRoutingResolver = resolver;
  routeCache.clear();
}

export function clearRoutingCache(): void {
  routeCache.clear();
}

export function isValidCoordinates(
  coords: Partial<GeoCoordinates> | null | undefined
): coords is GeoCoordinates {
  return Boolean(
    coords &&
      typeof coords.lat === "number" &&
      typeof coords.lon === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lon) &&
      coords.lat >= -90 &&
      coords.lat <= 90 &&
      coords.lon >= -180 &&
      coords.lon <= 180
  );
}

function cacheKey(from: GeoCoordinates, to: GeoCoordinates): string {
  return `${from.lat.toFixed(4)},${from.lon.toFixed(4)}->${to.lat.toFixed(4)},${to.lon.toFixed(4)}`;
}

/**
 * Provider-independent road-routing adapter.
 * Uses ROUTING_PROVIDER_URL / ROUTING_API_KEY / ROUTING_TIMEOUT_MS on the backend.
 * Never logs private coordinates or falls back to straight-line distance.
 */
export async function estimateRoadTravelMinutes(
  from: GeoCoordinates | null | undefined,
  to: GeoCoordinates | null | undefined
): Promise<RouteEstimateResult> {
  if (!isValidCoordinates(from) || !isValidCoordinates(to)) {
    return {
      durationMinutes: null,
      usedFallback: true,
      cached: false,
      reason: "Missing confirmed coordinates",
    };
  }

  if (
    Math.abs(from.lat - to.lat) < 0.0001 &&
    Math.abs(from.lon - to.lon) < 0.0001
  ) {
    return { durationMinutes: 0, usedFallback: false, cached: false };
  }

  const key = cacheKey(from, to);
  const now = Date.now();
  const hit = routeCache.get(key);
  if (hit && hit.expiresAt > now) {
    return {
      durationMinutes: hit.durationMinutes,
      usedFallback: false,
      cached: true,
    };
  }

  if (testRoutingResolver) {
    try {
      const mins = await testRoutingResolver(from, to);
      if (typeof mins === "number" && Number.isFinite(mins) && mins >= 0) {
        if (routeCache.size >= MAX_CACHE_SIZE) routeCache.clear();
        routeCache.set(key, {
          durationMinutes: mins,
          expiresAt: now + CACHE_TTL_MS,
        });
        return { durationMinutes: mins, usedFallback: false, cached: false };
      }
      return {
        durationMinutes: null,
        usedFallback: true,
        cached: false,
        reason: "Routing provider returned unavailable",
      };
    } catch {
      return {
        durationMinutes: null,
        usedFallback: true,
        cached: false,
        reason: "Routing request failed",
      };
    }
  }

  const baseUrl = process.env.ROUTING_PROVIDER_URL?.trim();
  if (!baseUrl) {
    return {
      durationMinutes: null,
      usedFallback: true,
      cached: false,
      reason: "ROUTING_PROVIDER_URL is not configured",
    };
  }

  const timeoutMs = Math.max(
    500,
    Number(process.env.ROUTING_TIMEOUT_MS || "4000") || 4000
  );
  const apiKey = process.env.ROUTING_API_KEY?.trim();

  try {
    // Supports OSRM-style base URL or generic ?fromLat=..&toLat=.. endpoint
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const url = cleanBase.includes("/route/v1")
      ? `${cleanBase}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`
      : `${cleanBase}?fromLat=${from.lat}&fromLon=${from.lon}&toLat=${to.lat}&toLon=${to.lon}`;

    const headers: Record<string, string> = { Accept: "application/json" };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        durationMinutes: null,
        usedFallback: true,
        cached: false,
        reason: `Routing provider HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      routes?: { duration?: number }[];
      durationMinutes?: number;
      durationSeconds?: number;
    };

    let mins: number | null = null;
    if (typeof data.durationMinutes === "number" && data.durationMinutes >= 0) {
      mins = data.durationMinutes;
    } else if (
      typeof data.durationSeconds === "number" &&
      data.durationSeconds >= 0
    ) {
      mins = data.durationSeconds / 60;
    } else if (
      Array.isArray(data.routes) &&
      typeof data.routes[0]?.duration === "number" &&
      data.routes[0].duration >= 0
    ) {
      mins = data.routes[0].duration / 60;
    }

    if (mins === null || !Number.isFinite(mins)) {
      return {
        durationMinutes: null,
        usedFallback: true,
        cached: false,
        reason: "Invalid routing provider response",
      };
    }

    if (routeCache.size >= MAX_CACHE_SIZE) routeCache.clear();
    routeCache.set(key, {
      durationMinutes: mins,
      expiresAt: now + CACHE_TTL_MS,
    });

    return { durationMinutes: mins, usedFallback: false, cached: false };
  } catch {
    return {
      durationMinutes: null,
      usedFallback: true,
      cached: false,
      reason: "Routing provider request timed out or failed",
    };
  }
}
