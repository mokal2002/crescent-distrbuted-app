import { Injectable } from "@nestjs/common";
import { isValidIndianPinCode } from "@crescent/shared";
import { AuthApiException } from "../auth/auth.types";
import { RateLimitService } from "../auth/rate-limit.service";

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
  constructor(private readonly rateLimitService: RateLimitService) {}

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
}
