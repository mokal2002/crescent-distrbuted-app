import { isValidIndianPinCode } from "./pincode";

export const LOCATION_COOKIE_NAME = "crescent_location";
export const LOCATION_STORAGE_KEY = "crescent_selected_location";

export type LocationSource = "saved" | "gps" | "map" | "search" | "manual";

/**
 * Non-sensitive location summary stored in browser/cookie for SSR and discovery.
 * Never includes houseNumber, street, phone, recipientName, or GPS coordinates.
 */
export interface SelectedLocation {
  pinCode: string;
  area?: string;
  city?: string;
  state?: string;
  label: string;
  addressId?: string;
  source: LocationSource;
}

export function formatLocationDisplay(loc: SelectedLocation | null): string {
  if (!loc) return "Select your location";
  const parts = [loc.area, loc.city].filter(Boolean);
  const place = parts.length > 0 ? parts.join(", ") : loc.label;
  if (place && loc.pinCode && !place.includes(loc.pinCode)) {
    return `${place} - ${loc.pinCode}`;
  }
  return place || loc.pinCode;
}

export function parseLocationJson(raw: string | undefined | null): SelectedLocation | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SelectedLocation>;
    if (!parsed || typeof parsed !== "object") return null;
    const pin = typeof parsed.pinCode === "string" ? parsed.pinCode.trim() : "";
    if (!isValidIndianPinCode(pin)) return null;
    return {
      pinCode: pin,
      area: typeof parsed.area === "string" ? parsed.area.slice(0, 80) : undefined,
      city: typeof parsed.city === "string" ? parsed.city.slice(0, 80) : undefined,
      state: typeof parsed.state === "string" ? parsed.state.slice(0, 80) : undefined,
      label: typeof parsed.label === "string" ? parsed.label.slice(0, 100) : pin,
      addressId: typeof parsed.addressId === "string" ? parsed.addressId.slice(0, 64) : undefined,
      source:
        parsed.source === "saved" ||
        parsed.source === "gps" ||
        parsed.source === "map" ||
        parsed.source === "search" ||
        parsed.source === "manual"
          ? parsed.source
          : "manual",
    };
  } catch {
    return null;
  }
}

export function writeLocationCookieAndStorage(loc: SelectedLocation | null): void {
  if (typeof window === "undefined") return;
  if (!loc) {
    try {
      window.localStorage.removeItem(LOCATION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    document.cookie = `${LOCATION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
    return;
  }

  // Strip any sensitive fields defensively before persisting
  const safeLoc: SelectedLocation = {
    pinCode: loc.pinCode,
    ...(loc.area ? { area: loc.area } : {}),
    ...(loc.city ? { city: loc.city } : {}),
    ...(loc.state ? { state: loc.state } : {}),
    label: loc.label,
    ...(loc.addressId ? { addressId: loc.addressId } : {}),
    source: loc.source,
  };
  const serialized = JSON.stringify(safeLoc);
  try {
    window.localStorage.setItem(LOCATION_STORAGE_KEY, serialized);
  } catch {
    // ignore storage errors
  }
  document.cookie = `${LOCATION_COOKIE_NAME}=${encodeURIComponent(serialized)}; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`;
}

export function readLocationStorage(): SelectedLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = parseLocationJson(raw);
      if (parsed) return parsed;
    }
  } catch {
    // ignore
  }
  // Fallback to cookie if localStorage was empty
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${LOCATION_COOKIE_NAME}=`));
  if (!match) return null;
  return parseLocationJson(decodeURIComponent(match.split("=").slice(1).join("=")));
}
