import { getExistingBookingWindow } from "./scheduling";
import {
  estimateRoadTravelMinutes,
  isValidCoordinates,
  type GeoCoordinates,
} from "./routing";

export interface ProviderTravelConfig {
  travelCalculationMode: "FIXED" | "DISTANCE_BASED";
  fixedTravelBufferMinutes: number;
  travelSafetyMarginMinutes: number;
  travelFallbackBufferMinutes: number;
}

export interface TravelBookingRecord {
  id: string;
  staffId: string | null;
  capacityReservedStaffId: string | null;
  deliveryType: "REMOTE" | "ONSITE" | string;
  startDate: Date;
  endDate: Date | null;
  timeSlot: string | null;
  serviceLatitude?: number | null;
  serviceLongitude?: number | null;
  service: { durationMinutes: number };
}

interface ItineraryItem {
  id: string;
  deliveryType: "REMOTE" | "ONSITE";
  startAt: Date;
  endAt: Date;
  coords: GeoCoordinates | null;
}

export async function computeRequiredTravelMinutes(
  fromCoords: GeoCoordinates | null,
  toCoords: GeoCoordinates | null,
  config: ProviderTravelConfig
): Promise<number> {
  if (config.travelCalculationMode === "FIXED") {
    return Math.max(0, config.fixedTravelBufferMinutes ?? 30);
  }

  if (!isValidCoordinates(fromCoords) || !isValidCoordinates(toCoords)) {
    return Math.max(0, config.travelFallbackBufferMinutes ?? 60);
  }

  const estimate = await estimateRoadTravelMinutes(fromCoords, toCoords);
  if (estimate.usedFallback || estimate.durationMinutes === null) {
    return Math.max(0, config.travelFallbackBufferMinutes ?? 60);
  }

  return (
    Math.ceil(estimate.durationMinutes) +
    Math.max(0, config.travelSafetyMarginMinutes ?? 15)
  );
}

/**
 * Computes the largest continuous free interval (in milliseconds) between
 * windowStart and windowEnd that is not occupied by intermediate appointments
 * (such as REMOTE sessions between two ONSITE bookings).
 */
function largestContinuousFreeGapMs(
  windowStart: Date,
  windowEnd: Date,
  intermediateItems: ItineraryItem[]
): number {
  const startMs = windowStart.getTime();
  const endMs = windowEnd.getTime();
  if (endMs <= startMs) return 0;

  const sorted = [...intermediateItems]
    .filter(
      (it) =>
        it.endAt.getTime() > startMs && it.startAt.getTime() < endMs
    )
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());

  let cursor = startMs;
  let maxGap = 0;

  for (const it of sorted) {
    const itemStart = Math.max(startMs, it.startAt.getTime());
    const itemEnd = Math.min(endMs, it.endAt.getTime());
    if (itemStart > cursor) {
      maxGap = Math.max(maxGap, itemStart - cursor);
    }
    cursor = Math.max(cursor, itemEnd);
  }

  if (endMs > cursor) {
    maxGap = Math.max(maxGap, endMs - cursor);
  }

  return maxGap;
}

/**
 * Validates whether a specific staff member's itinerary (assigned + internally reserved bookings)
 * can accommodate a proposed booking with full ONSITE travel buffer checks in both directions,
 * while ensuring intermediate REMOTE appointments occupy continuous time and cannot be travelled during.
 */
export async function validateStaffTravelItinerary(params: {
  staffId: string;
  staffDayBookings: TravelBookingRecord[];
  proposed: {
    startAt: Date;
    endAt: Date;
    deliveryType: "REMOTE" | "ONSITE" | string;
    coords: GeoCoordinates | null;
  };
  travelConfig: ProviderTravelConfig;
  excludeBookingId?: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const { staffId, staffDayBookings, proposed, travelConfig, excludeBookingId } =
    params;

  const staffItems: ItineraryItem[] = [];
  for (const b of staffDayBookings) {
    if (excludeBookingId && b.id === excludeBookingId) continue;
    const owner = b.staffId ?? b.capacityReservedStaffId;
    if (owner !== staffId) continue;

    const w = getExistingBookingWindow(b, b.service.durationMinutes || 60);
    const coords =
      isValidCoordinates({
        lat: b.serviceLatitude ?? undefined,
        lon: b.serviceLongitude ?? undefined,
      })
        ? { lat: b.serviceLatitude!, lon: b.serviceLongitude! }
        : null;

    staffItems.push({
      id: b.id,
      deliveryType: b.deliveryType === "REMOTE" ? "REMOTE" : "ONSITE",
      startAt: w.startAt,
      endAt: w.endAt,
      coords,
    });
  }

  const proposedItem: ItineraryItem = {
    id: "__proposed__",
    deliveryType: proposed.deliveryType === "REMOTE" ? "REMOTE" : "ONSITE",
    startAt: proposed.startAt,
    endAt: proposed.endAt,
    coords: isValidCoordinates(proposed.coords) ? proposed.coords : null,
  };

  const fullItinerary = [...staffItems, proposedItem].sort(
    (a, b) => a.startAt.getTime() - b.startAt.getTime()
  );

  // Check consecutive ONSITE pairs that involve or bracket the proposed booking
  const onsiteItems = fullItinerary.filter((it) => it.deliveryType === "ONSITE");
  for (let i = 0; i < onsiteItems.length - 1; i++) {
    const prevOnsite = onsiteItems[i];
    const nextOnsite = onsiteItems[i + 1];

    // Only need to validate pairs affected by the proposed booking
    const involvesProposed =
      prevOnsite.id === "__proposed__" ||
      nextOnsite.id === "__proposed__" ||
      (proposedItem.startAt.getTime() >= prevOnsite.endAt.getTime() &&
        proposedItem.endAt.getTime() <= nextOnsite.startAt.getTime());

    if (!involvesProposed) continue;

    const requiredMins = await computeRequiredTravelMinutes(
      prevOnsite.coords,
      nextOnsite.coords,
      travelConfig
    );

    if (requiredMins <= 0) continue;

    const intermediate = fullItinerary.filter(
      (it) =>
        it.id !== prevOnsite.id &&
        it.id !== nextOnsite.id &&
        it.endAt.getTime() > prevOnsite.endAt.getTime() &&
        it.startAt.getTime() < nextOnsite.startAt.getTime()
    );

    const freeGapMs = largestContinuousFreeGapMs(
      prevOnsite.endAt,
      nextOnsite.startAt,
      intermediate
    );

    if (freeGapMs < requiredMins * 60_000) {
      return {
        ok: false,
        reason: `Insufficient onsite travel time (${requiredMins} min required between appointments)`,
      };
    }
  }

  return { ok: true };
}
