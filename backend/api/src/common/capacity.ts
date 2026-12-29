import { Prisma } from "@crescent/db";
import { checkStaffServiceEligibility } from "@crescent/shared";
import {
  getExistingBookingWindow,
  intervalsOverlap,
  validateSchedulingRules,
} from "./scheduling";
import { type GeoCoordinates } from "./routing";
import {
  validateStaffTravelItinerary,
  type ProviderTravelConfig,
} from "./travel";

export interface CapacityStaffMember {
  id: string;
  name: string;
  role: string | null;
  staffType: string;
  isActive: boolean;
  workingHours: unknown;
  leaveDates: string[];
  serviceIds: string[];
  user: { isActive: boolean } | null;
  approvedSkills: { skillId: string }[];
}

export interface CapacityBookingRecord {
  id: string;
  serviceId: string;
  staffId: string | null;
  capacityReservedStaffId: string | null;
  deliveryType?: string;
  serviceLatitude?: number | null;
  serviceLongitude?: number | null;
  startDate: Date;
  endDate: Date | null;
  timeSlot: string | null;
  service: { durationMinutes: number };
}

export interface CapacityServiceContext {
  id: string;
  providerId: string;
  openingHours: unknown;
  requiredSkillIds: string[];
}

export interface CapacityProviderContext {
  id: string;
  workingHours: unknown;
  holidayDates: string[];
  bookingBufferMinutes: number;
  minBookingNoticeMinutes: number;
  maxAdvanceBookingDays: number;
  timezone: string;
  travelCalculationMode?: "FIXED" | "DISTANCE_BASED";
  fixedTravelBufferMinutes?: number;
  travelSafetyMarginMinutes?: number;
  travelFallbackBufferMinutes?: number;
}

export interface SlotCapacityResult {
  eligibleCapacity: number;
  occupiedCapacity: number;
  availableCapacity: number;
  slotEligibleStaff: CapacityStaffMember[];
  freeEligibleStaff: CapacityStaffMember[];
  busyStaffIds: Set<string>;
  legacyUnassignedCount: number;
  isSoloProvider: boolean;
  unavailableReason?: string;
}

/**
 * Filters provider active staff down to those qualified for the given service
 * (active staff, active linked user if any, serviceIds, and approved skills).
 * Results are sorted deterministically by staff ID ascending.
 */
export function getServiceQualifiedStaff(
  staffMembers: CapacityStaffMember[],
  service: CapacityServiceContext
): CapacityStaffMember[] {
  return staffMembers
    .filter(
      (s) =>
        checkStaffServiceEligibility({
          staffProviderId: service.providerId,
          serviceProviderId: service.providerId,
          staffIsActive: s.isActive,
          staffUserIsActive: s.user?.isActive ?? true,
          staffServiceIds: s.serviceIds,
          staffApprovedSkillIds: s.approvedSkills.map((sk) => sk.skillId),
          serviceId: service.id,
          serviceRequiredSkillIds: service.requiredSkillIds,
        }).eligible
    )
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Evaluates dynamic staff-based capacity for a single time window.
 * Checks ALL overlapping active bookings across all services of the provider.
 */
export function evaluateSlotCapacity(params: {
  startAt: Date;
  endAt: Date;
  dateKey: string;
  service: CapacityServiceContext;
  provider: CapacityProviderContext;
  totalActiveStaffCount: number;
  qualifiedStaff: CapacityStaffMember[];
  dayBookings: CapacityBookingRecord[];
  selectedStaff?: CapacityStaffMember | null;
  excludeBookingId?: string;
}): SlotCapacityResult {
  const {
    startAt,
    endAt,
    dateKey,
    service,
    provider,
    totalActiveStaffCount,
    qualifiedStaff,
    dayBookings,
    selectedStaff,
    excludeBookingId,
  } = params;

  const bufferMinutes = provider.bookingBufferMinutes ?? 0;

  // Base service + provider scheduling check (holidays, openingHours, notice, advance)
  const baseRuleCheck = validateSchedulingRules({
    startAt,
    endAt,
    dateKey,
    service: { id: service.id, openingHours: service.openingHours },
    provider,
    staff: null,
  });

  if (!baseRuleCheck.ok) {
    return {
      eligibleCapacity: 0,
      occupiedCapacity: 0,
      availableCapacity: 0,
      slotEligibleStaff: [],
      freeEligibleStaff: [],
      busyStaffIds: new Set<string>(),
      legacyUnassignedCount: 0,
      isSoloProvider: totalActiveStaffCount === 0,
      unavailableReason: baseRuleCheck.error,
    };
  }

  const overlappingBookings = dayBookings.filter((b) => {
    if (excludeBookingId && b.id === excludeBookingId) return false;
    const w = getExistingBookingWindow(b, b.service.durationMinutes);
    return intervalsOverlap(startAt, endAt, w.startAt, w.endAt, bufferMinutes);
  });

  // Solo-provider mode (Phase 4E Model C): only when provider has 0 active staff
  if (totalActiveStaffCount === 0) {
    const occupied = overlappingBookings.length > 0 ? 1 : 0;
    return {
      eligibleCapacity: 1,
      occupiedCapacity: occupied,
      availableCapacity: occupied === 0 ? 1 : 0,
      slotEligibleStaff: [],
      freeEligibleStaff: [],
      busyStaffIds: new Set<string>(),
      legacyUnassignedCount: occupied,
      isSoloProvider: true,
      unavailableReason: occupied > 0 ? "Already booked" : undefined,
    };
  }

  // Provider has active staff: evaluate each qualified staff member for this slot
  const slotEligibleStaff = qualifiedStaff.filter((s) => {
    const staffRule = validateSchedulingRules({
      startAt,
      endAt,
      dateKey,
      service: { id: service.id, openingHours: service.openingHours },
      provider,
      staff: {
        workingHours: s.workingHours,
        leaveDates: s.leaveDates,
        serviceIds: s.serviceIds,
      },
    });
    return staffRule.ok;
  });

  const busyStaffIds = new Set<string>();
  let legacyUnassignedCount = 0;

  for (const b of overlappingBookings) {
    const occupiedStaffId = b.staffId ?? b.capacityReservedStaffId;
    if (occupiedStaffId) {
      busyStaffIds.add(occupiedStaffId);
    } else {
      legacyUnassignedCount += 1;
    }
  }

  // If a specific staff member is requested, evaluate capacity for that staff member
  if (selectedStaff) {
    const selectedRule = validateSchedulingRules({
      startAt,
      endAt,
      dateKey,
      service: { id: service.id, openingHours: service.openingHours },
      provider,
      staff: {
        workingHours: selectedStaff.workingHours,
        leaveDates: selectedStaff.leaveDates,
        serviceIds: selectedStaff.serviceIds,
      },
    });
    if (!selectedRule.ok) {
      return {
        eligibleCapacity: 0,
        occupiedCapacity: 0,
        availableCapacity: 0,
        slotEligibleStaff,
        freeEligibleStaff: [],
        busyStaffIds,
        legacyUnassignedCount,
        isSoloProvider: false,
        unavailableReason: selectedRule.error,
      };
    }

    const isSelectedQualified = qualifiedStaff.some(
      (s) => s.id === selectedStaff.id
    );
    if (!isSelectedQualified) {
      return {
        eligibleCapacity: 0,
        occupiedCapacity: 0,
        availableCapacity: 0,
        slotEligibleStaff,
        freeEligibleStaff: [],
        busyStaffIds,
        legacyUnassignedCount,
        isSoloProvider: false,
        unavailableReason: "Selected staff is not eligible for this service",
      };
    }

    const freeStaff = slotEligibleStaff.filter((s) => !busyStaffIds.has(s.id));
    const selectedBusy =
      busyStaffIds.has(selectedStaff.id) ||
      freeStaff.length <= legacyUnassignedCount;

    return {
      eligibleCapacity: 1,
      occupiedCapacity: selectedBusy ? 1 : 0,
      availableCapacity: selectedBusy ? 0 : 1,
      slotEligibleStaff,
      freeEligibleStaff: selectedBusy ? [] : [selectedStaff],
      busyStaffIds,
      legacyUnassignedCount,
      isSoloProvider: false,
      unavailableReason: selectedBusy ? "Selected staff is booked" : undefined,
    };
  }

  const freeEligibleStaff = slotEligibleStaff.filter(
    (s) => !busyStaffIds.has(s.id)
  );
  const eligibleCapacity = slotEligibleStaff.length;
  const availableCapacity = Math.max(
    0,
    freeEligibleStaff.length - legacyUnassignedCount
  );
  const occupiedCapacity = Math.max(0, eligibleCapacity - availableCapacity);

  let unavailableReason: string | undefined;
  if (eligibleCapacity === 0) {
    unavailableReason = "No eligible staff available";
  } else if (availableCapacity === 0) {
    unavailableReason = "All eligible staff are booked";
  }

  return {
    eligibleCapacity,
    occupiedCapacity,
    availableCapacity,
    slotEligibleStaff,
    freeEligibleStaff,
    busyStaffIds,
    legacyUnassignedCount,
    isSoloProvider: false,
    unavailableReason,
  };
}

/**
 * Acquires deterministic PostgreSQL advisory locks inside an active transaction:
 * - Solo provider (0 active staff): provider:${providerId}:${dateKey}
 * - Staffed provider: staff:${staffId}:${dateKey} in ascending staffId order
 */
export async function acquireCapacityLocksInTx(
  tx: Prisma.TransactionClient,
  params: {
    providerId: string;
    dateKey: string;
    isSoloProvider: boolean;
    staffIds: string[];
  }
): Promise<void> {
  if (params.isSoloProvider) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`provider:${params.providerId}:${params.dateKey}`}))`;
    return;
  }

  const sortedUniqueIds = Array.from(new Set(params.staffIds)).sort((a, b) =>
    a.localeCompare(b)
  );
  for (const sid of sortedUniqueIds) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff:${sid}:${params.dateKey}`}))`;
  }
}

/**
 * Evaluates Step 4 dynamic staff slot capacity AND Step 7 per-staff
 * onsite travel itinerary constraints (FIXED or DISTANCE_BASED + fallback).
 */
export async function evaluateSlotCapacityWithTravel(params: {
  startAt: Date;
  endAt: Date;
  dateKey: string;
  service: CapacityServiceContext & { deliveryType?: "REMOTE" | "ONSITE" | string };
  provider: CapacityProviderContext;
  totalActiveStaffCount: number;
  qualifiedStaff: CapacityStaffMember[];
  dayBookings: CapacityBookingRecord[];
  selectedStaff?: CapacityStaffMember | null;
  proposedCoords?: GeoCoordinates | null;
  excludeBookingId?: string;
}): Promise<SlotCapacityResult> {
  const base = evaluateSlotCapacity(params);
  if (base.isSoloProvider || base.freeEligibleStaff.length === 0) {
    return base;
  }

  const travelConfig: ProviderTravelConfig = {
    travelCalculationMode: params.provider.travelCalculationMode ?? "FIXED",
    fixedTravelBufferMinutes: params.provider.fixedTravelBufferMinutes ?? 30,
    travelSafetyMarginMinutes: params.provider.travelSafetyMarginMinutes ?? 15,
    travelFallbackBufferMinutes:
      params.provider.travelFallbackBufferMinutes ?? 60,
  };

  const proposedDeliveryType =
    params.service.deliveryType === "REMOTE" ? "REMOTE" : "ONSITE";
  const travelDayBookings = params.dayBookings.map((b) => ({
    ...b,
    deliveryType: b.deliveryType === "REMOTE" ? "REMOTE" : "ONSITE",
  }));

  const checks = await Promise.all(
    base.freeEligibleStaff.map(async (st) => {
      const res = await validateStaffTravelItinerary({
        staffId: st.id,
        staffDayBookings: travelDayBookings,
        proposed: {
          startAt: params.startAt,
          endAt: params.endAt,
          deliveryType: proposedDeliveryType,
          coords: params.proposedCoords ?? null,
        },
        travelConfig,
        excludeBookingId: params.excludeBookingId,
      });
      return { st, ok: res.ok };
    })
  );

  const travelEligibleFree = checks.filter((c) => c.ok).map((c) => c.st);
  const availableCapacity = Math.max(
    0,
    travelEligibleFree.length - base.legacyUnassignedCount
  );
  const occupiedCapacity = Math.max(
    0,
    base.eligibleCapacity - availableCapacity
  );

  let unavailableReason = base.unavailableReason;
  if (availableCapacity === 0 && base.freeEligibleStaff.length > 0) {
    unavailableReason = params.selectedStaff
      ? "Selected staff has insufficient travel time"
      : "No staff available for this travel window";
  }

  return {
    ...base,
    occupiedCapacity,
    availableCapacity,
    freeEligibleStaff: travelEligibleFree,
    unavailableReason,
  };
}
