import { Inject, Injectable, Optional } from "@nestjs/common";
import { prisma as defaultPrisma, type PrismaClient } from "@crescent/db";
import { isServiceAvailableInPinCode, isValidIndianPinCode } from "@crescent/shared";
import { PRISMA_CLIENT } from "../auth/auth.service";
import { AuthApiException } from "../auth/auth.types";
import { RateLimitService } from "../auth/rate-limit.service";
import { buildPublicDiscoveryWhere } from "../services/service-discovery.util";

const PIN_LOCALITY_HINTS: Record<string, { locality: string; city: string; state: string }> = {
  "400001": { locality: "Fort", city: "Mumbai", state: "Maharashtra" },
  "400053": { locality: "Andheri West", city: "Mumbai", state: "Maharashtra" },
  "400058": { locality: "Andheri West", city: "Mumbai", state: "Maharashtra" },
  "400059": { locality: "Andheri East / Marol", city: "Mumbai", state: "Maharashtra" },
  "400060": { locality: "Jogeshwari East", city: "Mumbai", state: "Maharashtra" },
  "400062": { locality: "Goregaon West", city: "Mumbai", state: "Maharashtra" },
  "400063": { locality: "Goregaon East", city: "Mumbai", state: "Maharashtra" },
  "400064": { locality: "Malad West", city: "Mumbai", state: "Maharashtra" },
  "400065": { locality: "Aarey Colony", city: "Mumbai", state: "Maharashtra" },
  "400066": { locality: "Borivali East", city: "Mumbai", state: "Maharashtra" },
  "400067": { locality: "Kandivali West", city: "Mumbai", state: "Maharashtra" },
  "400069": { locality: "Andheri East", city: "Mumbai", state: "Maharashtra" },
  "400090": { locality: "Goregaon East", city: "Mumbai", state: "Maharashtra" },
  "400091": { locality: "Borivali West", city: "Mumbai", state: "Maharashtra" },
  "400092": { locality: "Borivali West", city: "Mumbai", state: "Maharashtra" },
  "400093": { locality: "Andheri East / Chakala", city: "Mumbai", state: "Maharashtra" },
  "400095": { locality: "Malad West / Marve", city: "Mumbai", state: "Maharashtra" },
  "400097": { locality: "Malad East", city: "Mumbai", state: "Maharashtra" },
  "400101": { locality: "Kandivali East", city: "Mumbai", state: "Maharashtra" },
  "400102": { locality: "Jogeshwari West", city: "Mumbai", state: "Maharashtra" },
  "400103": { locality: "Dahisar West / Borivali", city: "Mumbai", state: "Maharashtra" },
  "400104": { locality: "Goregaon West / Motilal Nagar", city: "Mumbai", state: "Maharashtra" },
};

export interface PinServiceabilityResult {
  pinCode: string;
  valid: boolean;
  onsiteAvailable: boolean;
  onsiteServiceCount: number;
  remoteServiceCount: number;
  locality: string | null;
  city: string | null;
  state: string | null;
  service?: {
    slug: string;
    deliveryType: "REMOTE" | "ONSITE";
    available: boolean;
  };
  message: string;
}

export interface GeocodedLocationResult {
  displayName: string;
  houseNumber: string;
  street: string;
  area: string;
  city: string;
  state: string;
  country: string;
  pinCode: string | null;
  pinCodeReliable: boolean;
  lat: number;
  lon: number;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  state_district?: string;
  state?: string;
  country?: string;
  postcode?: string;
}

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

@Injectable()
export class LocationService {
  private readonly prisma: PrismaClient;

  constructor(
    private readonly rateLimitService: RateLimitService,
    @Optional() @Inject(PRISMA_CLIENT) prismaClient?: PrismaClient
  ) {
    this.prisma = prismaClient ?? defaultPrisma;
  }

  private getProviderBaseUrl(): string {
    return (
      process.env.GEOCODING_PROVIDER_URL?.trim() ||
      "https://nominatim.openstreetmap.org"
    ).replace(/\/+$/, "");
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent":
        process.env.GEOCODING_USER_AGENT?.trim() ||
        "CrescentMarketplace/1.0 (https://crescent.local)",
    };
    const apiKey = process.env.GEOCODING_API_KEY?.trim();
    if (apiKey) {
      headers["X-Api-Key"] = apiKey;
    }
    return headers;
  }

  private mapNominatimItem(item: NominatimItem): GeocodedLocationResult {
    const addr = item.address ?? {};
    const rawPostcode = (addr.postcode || "").replace(/\s+/g, "").trim();
    const pinCodeReliable = isValidIndianPinCode(rawPostcode);
    const pinCode = pinCodeReliable ? rawPostcode : null;

    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.city_district ||
      "";
    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      "";
    const street = addr.road || addr.pedestrian || area || "";
    const state = addr.state || "";
    const country = addr.country || "India";

    return {
      displayName: item.display_name || [area, city, state].filter(Boolean).join(", "),
      houseNumber: addr.house_number || "",
      street,
      area,
      city,
      state,
      country,
      pinCode,
      pinCodeReliable,
      lat: Number(item.lat ?? 0),
      lon: Number(item.lon ?? 0),
    };
  }

  async search(query: string, clientIp: string): Promise<{ results: GeocodedLocationResult[] }> {
    const rl = this.rateLimitService.checkRateLimit(`loc_search:${clientIp}`, 30, 60_000);
    if (!rl.allowed) {
      throw new AuthApiException("Too many location search requests. Please wait a moment.", 429);
    }

    const q = query.trim();
    if (q.length < 2 || q.length > 200) {
      throw new AuthApiException("Search query must be between 2 and 200 characters.", 400);
    }

    const url = new URL(`${this.getProviderBaseUrl()}/search`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("countrycodes", "in");
    url.searchParams.set("limit", "6");
    url.searchParams.set("q", q);

    try {
      const res = await fetch(url.toString(), {
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        throw new Error(`Geocoder HTTP ${res.status}`);
      }
      const data = (await res.json()) as NominatimItem[];
      const results = Array.isArray(data)
        ? data.map((item) => this.mapNominatimItem(item))
        : [];
      return { results };
    } catch {
      throw new AuthApiException(
        "Address search is temporarily unavailable. Please enter your address manually.",
        502
      );
    }
  }

  async reverse(
    latRaw: string | undefined,
    lonRaw: string | undefined,
    clientIp: string
  ): Promise<{ location: GeocodedLocationResult }> {
    const rl = this.rateLimitService.checkRateLimit(`loc_rev:${clientIp}`, 30, 60_000);
    if (!rl.allowed) {
      throw new AuthApiException("Too many location lookup requests. Please wait a moment.", 429);
    }

    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      throw new AuthApiException("Valid latitude and longitude coordinates are required.", 400);
    }

    const url = new URL(`${this.getProviderBaseUrl()}/reverse`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));

    try {
      const res = await fetch(url.toString(), {
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        throw new Error(`Reverse geocoder HTTP ${res.status}`);
      }
      const item = (await res.json()) as NominatimItem & { error?: string };
      if (!item || item.error) {
        throw new Error(item?.error || "Location not found");
      }
      return { location: this.mapNominatimItem(item) };
    } catch {
      throw new AuthApiException(
        "Could not resolve address from coordinates. Please enter your address and PIN code manually.",
        502
      );
    }
  }

  async checkServiceability(
    pinCodeRaw: string | undefined,
    serviceSlug: string | undefined,
    clientIp: string
  ): Promise<PinServiceabilityResult> {
    const rl = this.rateLimitService.checkRateLimit(`loc_serv:${clientIp}`, 60, 60_000);
    if (!rl.allowed) {
      throw new AuthApiException("Too many PIN verification requests. Please wait a moment.", 429);
    }

    const pinCode = (pinCodeRaw || "").trim();
    if (!isValidIndianPinCode(pinCode)) {
      throw new AuthApiException(
        "Invalid Indian PIN code. Enter a 6-digit PIN starting with 1-9.",
        400
      );
    }

    const activePublishedBase = {
      status: "PUBLISHED" as const,
      provider: { isActive: true, isVerifiedProvider: true },
    };

    const onsiteWhere = {
      ...activePublishedBase,
      ...buildPublicDiscoveryWhere({ deliveryType: "ONSITE", pinCode }),
    };

    const [onsiteServiceCount, remoteServiceCount, sampleOnsiteService, targetService] =
      await Promise.all([
        this.prisma.service.count({ where: onsiteWhere }),
        this.prisma.service.count({
          where: { ...activePublishedBase, deliveryType: "REMOTE" },
        }),
        this.prisma.service.findFirst({
          where: onsiteWhere,
          select: { city: true },
        }),
        serviceSlug?.trim()
          ? this.prisma.service.findFirst({
              where: {
                slug: serviceSlug.trim(),
                ...activePublishedBase,
              },
              select: {
                slug: true,
                deliveryType: true,
                servicePinCodes: true,
                inheritProviderPinCodes: true,
                provider: { select: { servicePinCodes: true } },
              },
            })
          : Promise.resolve(null),
      ]);

    const hint = PIN_LOCALITY_HINTS[pinCode];
    const locality = hint?.locality || null;
    const city = hint?.city || sampleOnsiteService?.city || null;
    const state = hint?.state || (city === "Mumbai" ? "Maharashtra" : null);

    let serviceCheck: PinServiceabilityResult["service"] | undefined;
    if (targetService) {
      const available =
        targetService.deliveryType === "REMOTE"
          ? true
          : isServiceAvailableInPinCode(
              pinCode,
              targetService,
              targetService.provider
            ).available;
      serviceCheck = {
        slug: targetService.slug,
        deliveryType: targetService.deliveryType,
        available,
      };
    }

    const onsiteAvailable = onsiteServiceCount > 0;
    const placeLabel = [locality, city].filter(Boolean).join(", ");
    const message = onsiteAvailable
      ? `Onsite & Remote services available in ${pinCode}${placeLabel ? ` (${placeLabel})` : ""}.`
      : `Onsite services are not yet available in ${pinCode}${placeLabel ? ` (${placeLabel})` : ""}. Remote services remain available.`;

    return {
      pinCode,
      valid: true,
      onsiteAvailable,
      onsiteServiceCount,
      remoteServiceCount,
      locality,
      city,
      state,
      ...(serviceCheck ? { service: serviceCheck } : {}),
      message,
    };
  }
}
