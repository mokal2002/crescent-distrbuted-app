import { Prisma, type PrismaClient } from "@prisma/client";

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function parseTimeSlotMinutes(slot: string | null | undefined): number | null {
  if (!slot) return null;
  const trimmed = slot.trim().toUpperCase();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    let hours = Number(match12[1]);
    const minutes = Number(match12[2]);
    const meridiem = match12[3];
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (meridiem === "AM" && hours === 12) hours = 0;
    else if (meridiem === "PM" && hours !== 12) hours += 12;
    return hours * 60 + minutes;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hours = Number(match24[1]);
    const minutes = Number(match24[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }
  return null;
}

function getWindow(
  startDateInput: Date,
  endDateInput: Date | null,
  timeSlot: string | null,
  durationMinutes = 60
) {
  const base = new Date(startDateInput);
  const year = base.getFullYear();
  const month = base.getMonth();
  const day = base.getDate();
  const dayStart = new Date(year, month, day, 0, 0, 0, 0);
  const dayEnd = new Date(year, month, day, 23, 59, 59, 999);
  const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const slotMinutes = parseTimeSlotMinutes(timeSlot);
  const startMinutes =
    slotMinutes !== null ? slotMinutes : base.getHours() * 60 + base.getMinutes();

  const startAt = new Date(
    year,
    month,
    day,
    Math.floor(startMinutes / 60),
    startMinutes % 60,
    0,
    0
  );
  const safeDur = Math.max(15, durationMinutes || 60);
  const endAt = endDateInput
    ? new Date(endDateInput)
    : new Date(startAt.getTime() + safeDur * 60_000);
  return { startAt, endAt, dayStart, dayEnd, dateKey };
}

function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
  bufferMinutes = 0
): boolean {
  const bufMs = Math.max(0, bufferMinutes) * 60_000;
  return (
    aStart.getTime() < bEnd.getTime() + bufMs &&
    aEnd.getTime() + bufMs > bStart.getTime()
  );
}

function coversSchedule(
  workingHours: unknown,
  startAt: Date,
  endAt: Date
): boolean {
  if (!workingHours || typeof workingHours !== "object") return true;
  const record = workingHours as Record<string, unknown>;
  const dayKey = WEEKDAY_KEYS[startAt.getDay()];
  const dayConfig = record[dayKey] as
    | {
        enabled?: boolean;
        start?: string;
        end?: string;
        intervals?: { start: string; end: string }[];
      }
    | undefined;
  if (!dayConfig) return true;
  if (dayConfig.enabled === false) return false;

  const intervals =
    Array.isArray(dayConfig.intervals) && dayConfig.intervals.length > 0
      ? dayConfig.intervals
      : dayConfig.start && dayConfig.end
        ? [{ start: dayConfig.start, end: dayConfig.end }]
        : [];
  if (intervals.length === 0) return true;

  const reqStartMin = startAt.getHours() * 60 + startAt.getMinutes();
  const reqEndMin = endAt.getHours() * 60 + endAt.getMinutes();

  return intervals.some((iv) => {
    const s = parseTimeSlotMinutes(iv.start);
    const e = parseTimeSlotMinutes(iv.end);
    if (s === null || e === null) return false;
    return reqStartMin >= s && reqEndMin <= e;
  });
}

async function enqueueOutboxInTx(
  tx: Prisma.TransactionClient,
  events: {
    idempotencyKey: string;
    eventType: string;
    recipientId: string;
    title: string;
    body: string;
    link?: string;
    metadata?: Record<string, unknown>;
  }[]
) {
  for (const ev of events) {
    await tx.notificationOutbox.upsert({
      where: { idempotencyKey: ev.idempotencyKey },
      create: {
        idempotencyKey: ev.idempotencyKey,
        eventType: ev.eventType,
        recipientId: ev.recipientId,
        title: ev.title,
        body: ev.body,
        notificationType: "BOOKING",
        link: ev.link ?? "/dashboard?tab=bookings",
        metadata: (ev.metadata ?? {}) as Prisma.InputJsonValue,
        status: "PENDING",
      },
      update: {},
    });
  }
}

export interface AutoOfferBatchResult {
  dispatchedBookings: number;
  offersCreated: number;
  expiredOffers: number;
  exhaustedBookings: number;
}

export async function dispatchOfferBatchForBookingInTx(
  tx: Prisma.TransactionClient,
  bookingId: string,
  now: Date,
  excludeAlreadyOffered: boolean
): Promise<{
  offersCreated: number;
  exhausted: boolean;
}> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: {
        select: {
          id: true,
          title: true,
          deliveryType: true,
          durationMinutes: true,
          requiredSkills: { select: { skillId: true } },
        },
      },
      provider: {
        select: {
          id: true,
          bookingBufferMinutes: true,
          holidayDates: true,
          staffOfferTimeoutMinutes: true,
        },
      },
      staffOffers: {
        select: { staffMemberId: true, status: true },
      },
    },
  });

  if (
    !booking ||
    booking.staffId !== null ||
    !["CONFIRMED", "PAID"].includes(booking.status)
  ) {
    return { offersCreated: 0, exhausted: false };
  }

  const win = getWindow(
    booking.startDate,
    booking.endDate,
    booking.timeSlot,
    booking.service.durationMinutes || 60
  );

  // Exclude staff who already rejected, or (on re-eval) any staff already offered
  const excludedStaffIds = new Set<string>();
  for (const o of booking.staffOffers) {
    if (
      o.status === "REJECTED" ||
      (excludeAlreadyOffered &&
        (o.status === "EXPIRED" || o.status === "PENDING"))
    ) {
      excludedStaffIds.add(o.staffMemberId);
    }
  }

  const staffList = await tx.staffMember.findMany({
    where: {
      providerId: booking.providerId,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      userId: true,
      staffType: true,
      isActive: true,
      workingHours: true,
      leaveDates: true,
      serviceIds: true,
      user: { select: { isActive: true } },
      approvedSkills: { select: { skillId: true } },
    },
    orderBy: { id: "asc" },
  });

  const dayBookings = await tx.booking.findMany({
    where: {
      id: { not: booking.id },
      providerId: booking.providerId,
      startDate: { gte: win.dayStart, lte: win.dayEnd },
      status: { notIn: ["CANCELLED", "EXPIRED"] },
    },
    select: {
      id: true,
      staffId: true,
      capacityReservedStaffId: true,
      startDate: true,
      endDate: true,
      timeSlot: true,
      service: { select: { durationMinutes: true } },
    },
  });

  const bufferMinutes = booking.provider.bookingBufferMinutes ?? 0;
  const busyStaffIds = new Set<string>();
  for (const b of dayBookings) {
    const bw = getWindow(
      b.startDate,
      b.endDate,
      b.timeSlot,
      b.service.durationMinutes || 60
    );
    if (intervalsOverlap(win.startAt, win.endAt, bw.startAt, bw.endAt, bufferMinutes)) {
      const occ = b.staffId ?? b.capacityReservedStaffId;
      if (occ) busyStaffIds.add(occ);
    }
  }

  const reqSkillIds = booking.service.requiredSkills.map((r) => r.skillId);
  const eligibleStaff = staffList.filter((s) => {
    if (excludedStaffIds.has(s.id)) return false;
    if (!s.isActive) return false;
    if (s.user && !s.user.isActive) return false;
    if (s.serviceIds.length > 0 && !s.serviceIds.includes(booking.serviceId)) {
      return false;
    }
    const approvedSet = new Set(s.approvedSkills.map((sk) => sk.skillId));
    if (!reqSkillIds.every((id) => approvedSet.has(id))) return false;
    if (s.leaveDates.includes(win.dateKey)) return false;
    if (!coversSchedule(s.workingHours, win.startAt, win.endAt)) return false;
    if (busyStaffIds.has(s.id)) return false;
    return true;
  });

  const nextAttempt = (booking.autoOfferAttempt ?? 0) + 1;

  if (eligibleStaff.length === 0) {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        autoOfferStatus: "EXHAUSTED",
        autoOfferScheduledAt: null,
        autoOfferDispatchedAt: now,
        autoOfferAttempt: nextAttempt,
      },
    });
    await enqueueOutboxInTx(tx, [
      {
        idempotencyKey: `auto_offer:exhausted:${booking.id}:attempt:${nextAttempt}`,
        eventType: "PROVIDER_ASSIGNMENT_REQUIRED",
        recipientId: booking.providerId,
        title: `Manual Assignment Required — ${booking.bookingNumber}`,
        body: `No eligible staff accepted or remained available for ${booking.service.title} (${win.dateKey} ${booking.timeSlot || ""}). Please assign staff manually.`,
        metadata: { bookingId: booking.id, bookingNumber: booking.bookingNumber },
      },
    ]);
    return { offersCreated: 0, exhausted: true };
  }

  const timeoutMin = Math.max(1, booking.provider.staffOfferTimeoutMinutes || 5);
  const expiresAt = new Date(now.getTime() + timeoutMin * 60_000);

  const outboxEvents: {
    idempotencyKey: string;
    eventType: string;
    recipientId: string;
    title: string;
    body: string;
    metadata: Record<string, unknown>;
  }[] = [];

  for (const st of eligibleStaff) {
    await tx.staffBookingOffer.upsert({
      where: {
        bookingId_staffMemberId_attempt: {
          bookingId: booking.id,
          staffMemberId: st.id,
          attempt: nextAttempt,
        },
      },
      create: {
        bookingId: booking.id,
        staffMemberId: st.id,
        providerId: booking.providerId,
        attempt: nextAttempt,
        status: "PENDING",
        expiresAt,
      },
      update: {},
    });

    if (st.userId) {
      outboxEvents.push({
        idempotencyKey: `staff_offer:created:${booking.id}:${st.id}:attempt:${nextAttempt}`,
        eventType: "STAFF_BOOKING_OFFER_CREATED",
        recipientId: st.userId,
        title: `New Booking Offer — ${booking.bookingNumber}`,
        body: `${booking.service.title} (${booking.deliveryType}) on ${win.dateKey} at ${booking.timeSlot || "TBD"}. Respond before ${expiresAt.toISOString()}.`,
        metadata: {
          bookingId: booking.id,
          bookingNumber: booking.bookingNumber,
          attempt: nextAttempt,
          expiresAt: expiresAt.toISOString(),
        },
      });
    }
  }

  await tx.booking.update({
    where: { id: booking.id },
    data: {
      autoOfferStatus: "OFFERS_SENT",
      autoOfferScheduledAt: null,
      autoOfferDispatchedAt: now,
      autoOfferAttempt: nextAttempt,
    },
  });

  await enqueueOutboxInTx(tx, outboxEvents);
  return { offersCreated: eligibleStaff.length, exhausted: false };
}

export async function processAutoStaffOffersBatch(
  prisma: PrismaClient,
  now = new Date()
): Promise<AutoOfferBatchResult> {
  let dispatchedBookings = 0;
  let offersCreated = 0;
  let expiredOffers = 0;
  let exhaustedBookings = 0;

  // 1. Dispatch due scheduled automatic offers
  const dueBookings = await prisma.booking.findMany({
    where: {
      autoOfferStatus: "SCHEDULED",
      autoOfferScheduledAt: { lte: now },
      staffId: null,
      status: { in: ["CONFIRMED", "PAID"] },
    },
    select: { id: true },
    take: 25,
    orderBy: { autoOfferScheduledAt: "asc" },
  });

  for (const row of dueBookings) {
    const res = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auto_offer:${row.id}`}))`;
      const fresh = await tx.booking.findUnique({
        where: { id: row.id },
        select: {
          autoOfferStatus: true,
          autoOfferScheduledAt: true,
          staffId: true,
          status: true,
        },
      });
      if (
        !fresh ||
        fresh.autoOfferStatus !== "SCHEDULED" ||
        !fresh.autoOfferScheduledAt ||
        fresh.autoOfferScheduledAt > now ||
        fresh.staffId !== null ||
        !["CONFIRMED", "PAID"].includes(fresh.status)
      ) {
        return { offersCreated: 0, exhausted: false, skipped: true };
      }
      const r = await dispatchOfferBatchForBookingInTx(tx, row.id, now, false);
      return { ...r, skipped: false };
    });
    if (!res.skipped) {
      dispatchedBookings += 1;
      offersCreated += res.offersCreated;
      if (res.exhausted) exhaustedBookings += 1;
    }
  }

  // 2. Expire timed-out PENDING offers and re-evaluate
  const expiredRows = await prisma.staffBookingOffer.findMany({
    where: {
      status: "PENDING",
      expiresAt: { lte: now },
    },
    select: { bookingId: true },
    distinct: ["bookingId"],
    take: 25,
  });

  for (const row of expiredRows) {
    const res = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auto_offer:${row.bookingId}`}))`;
      const pendingExpired = await tx.staffBookingOffer.findMany({
        where: {
          bookingId: row.bookingId,
          status: "PENDING",
          expiresAt: { lte: now },
        },
        include: {
          staffMember: { select: { userId: true } },
          booking: {
            select: {
              id: true,
              bookingNumber: true,
              providerId: true,
              staffId: true,
              status: true,
              service: { select: { title: true } },
            },
          },
        },
      });
      if (pendingExpired.length === 0) {
        return { expired: 0, offersCreated: 0, exhausted: false };
      }

      await tx.staffBookingOffer.updateMany({
        where: { id: { in: pendingExpired.map((o) => o.id) }, status: "PENDING" },
        data: { status: "EXPIRED", respondedAt: now },
      });

      const expEvents = pendingExpired
        .filter((o) => o.staffMember.userId)
        .map((o) => ({
          idempotencyKey: `staff_offer:expired:${o.id}`,
          eventType: "STAFF_BOOKING_OFFER_EXPIRED",
          recipientId: o.staffMember.userId!,
          title: `Booking Offer Expired — ${o.booking.bookingNumber}`,
          body: `Your offer for ${o.booking.service.title} has expired.`,
          metadata: { offerId: o.id, bookingId: o.bookingId },
        }));
      await enqueueOutboxInTx(tx, expEvents);

      const remainingPending = await tx.staffBookingOffer.count({
        where: { bookingId: row.bookingId, status: "PENDING" },
      });

      let created = 0;
      let exhausted = false;
      if (
        remainingPending === 0 &&
        pendingExpired[0].booking.staffId === null &&
        ["CONFIRMED", "PAID"].includes(pendingExpired[0].booking.status)
      ) {
        const reeval = await dispatchOfferBatchForBookingInTx(
          tx,
          row.bookingId,
          now,
          true
        );
        created = reeval.offersCreated;
        exhausted = reeval.exhausted;
      }

      return {
        expired: pendingExpired.length,
        offersCreated: created,
        exhausted,
      };
    });

    expiredOffers += res.expired;
    offersCreated += res.offersCreated;
    if (res.exhausted) exhaustedBookings += 1;
  }

  return {
    dispatchedBookings,
    offersCreated,
    expiredOffers,
    exhaustedBookings,
  };
}
