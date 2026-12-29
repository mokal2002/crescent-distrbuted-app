import { Inject, Injectable } from "@nestjs/common";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  bookingCreateSchema,
  bookingStatusSchema,
  buildAddressSnapshot,
  checkStaffServiceEligibility,
  formatCustomerAddress,
  isServiceAvailableInPinCode,
} from "@crescent/shared";
import { PRISMA_CLIENT } from "../auth/auth.service";
import { AuthApiException, type SessionUser } from "../auth/auth.types";
import { RateLimitService } from "../auth/rate-limit.service";
import { createApiLogger } from "../common/logger";
import {
  dispatchOutboxBestEffort,
  enqueueOutboxEvents,
  type OutboxEventInput,
} from "../common/outbox";
import {
  calculateBookingPricing,
  computeBookingWindow,
  getExistingBookingWindow,
  intervalsOverlap,
  validateSchedulingRules,
} from "../common/scheduling";
import {
  acquireCapacityLocksInTx,
  evaluateSlotCapacity,
  evaluateSlotCapacityWithTravel,
  getServiceQualifiedStaff,
} from "../common/capacity";
import { isValidCoordinates } from "../common/routing";
import { validateStaffTravelItinerary } from "../common/travel";
import { loadApiEnv } from "../config/env";
import { MailService } from "../mail/mail.service";

function sanitizeBookingForResponse<
  T extends {
    capacityReservedStaffId?: unknown;
    serviceLatitude?: unknown;
    serviceLongitude?: unknown;
    statusHistory?: unknown;
    staffOffers?: unknown;
  }
>(booking: T, viewerRole?: string): Omit<T, "capacityReservedStaffId" | "serviceLatitude" | "serviceLongitude"> {
  if (!booking || typeof booking !== "object") return booking;
  const {
    capacityReservedStaffId: _omit,
    serviceLatitude: _omitLat,
    serviceLongitude: _omitLon,
    ...rest
  } = booking;
  const hideOffers =
    viewerRole === "CUSTOMER" || viewerRole === "STAFF";
  const cleaned = hideOffers
    ? (() => {
        const { staffOffers: _so, ...withoutOffers } = rest;
        return withoutOffers;
      })()
    : rest;
  if (viewerRole === "CUSTOMER" && Array.isArray(cleaned.statusHistory)) {
    return {
      ...cleaned,
      statusHistory: (cleaned.statusHistory as Record<string, unknown>[]).map(
        (entry) => {
          if (!entry || typeof entry !== "object") return entry;
          const { internalNote: _internal, ...publicEntry } = entry;
          return publicEntry;
        }
      ),
    } as unknown as Omit<T, "capacityReservedStaffId" | "serviceLatitude" | "serviceLongitude">;
  }
  return cleaned as unknown as Omit<T, "capacityReservedStaffId" | "serviceLatitude" | "serviceLongitude">;
}

@Injectable()
export class BookingsService {
  constructor(
    @Inject(PRISMA_CLIENT) private readonly prisma: PrismaClient,
    private readonly rateLimitService: RateLimitService,
    private readonly mailService: MailService
  ) {}

  async listBookings(
    user: SessionUser,
    query: {
      scope?: string;
      status?: string;
      page?: string;
      pageSize?: string;
    }
  ) {
    const scope =
      query.scope ||
      (user.role === "ADMIN" || user.role === "SUPER_ADMIN" ? "all" : "mine");
    const status = query.status;
    const isPaginated =
      query.page !== undefined || query.pageSize !== undefined;

    let page = 1;
    let pageSize = 20;
    if (isPaginated) {
      if (query.page !== undefined) {
        page = Number(query.page);
        if (!Number.isInteger(page) || page < 1) {
          throw new AuthApiException(
            "Invalid page number; must be a positive integer.",
            400
          );
        }
      }
      if (query.pageSize !== undefined) {
        pageSize = Number(query.pageSize);
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
          throw new AuthApiException(
            "Invalid pageSize; must be an integer between 1 and 100.",
            400
          );
        }
      }
    }

    const where: Record<string, unknown> = {};
    if (status && status !== "ALL") {
      where.status = status;
    }

    let staffRecord: { id: string; providerId: string; isActive: boolean } | null =
      null;
    if (
      (user.role === "ADMIN" || user.role === "SUPER_ADMIN") &&
      scope === "all"
    ) {
      // Admin sees all platform bookings
    } else if (user.role === "STAFF") {
      staffRecord = await this.prisma.staffMember.findFirst({
        where: { userId: user.id },
        select: { id: true, providerId: true, isActive: true },
      });
      if (!staffRecord || !staffRecord.isActive) {
        where.id = "__none__";
      } else {
        where.OR = [
          { staffId: staffRecord.id },
          {
            providerId: staffRecord.providerId,
            staffId: null,
            staffAssignmentStatus: "OFFERED",
            status: { notIn: ["COMPLETED", "CANCELLED", "EXPIRED"] },
          },
          {
            staffOffers: {
              some: {
                staffMemberId: staffRecord.id,
                status: "PENDING",
              },
            },
          },
        ];
      }
    } else if (user.role === "PROVIDER" || scope === "provider") {
      where.providerId = user.id;
    } else {
      where.customerId = user.id;
    }

    const bookingQuery = {
      where: where as Prisma.BookingWhereInput,
      orderBy: { createdAt: "desc" as const },
      ...(isPaginated ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      include: {
        service: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            gallery: true,
            city: true,
            requiredSkills: {
              include: {
                skill: { select: { id: true, name: true } },
              },
            },
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        provider: {
          select: {
            id: true,
            name: true,
            businessName: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        staff: {
          select: { id: true, name: true, role: true, phone: true, email: true },
        },
        review: {
          select: { id: true, rating: true },
        },
        staffOffers: {
          orderBy: { createdAt: "desc" as const },
          select: {
            id: true,
            staffMemberId: true,
            attempt: true,
            status: true,
            expiresAt: true,
            respondedAt: true,
            rejectionReason: true,
            staffMember: {
              select: { id: true, name: true, staffType: true },
            },
          },
        },
      },
    };

    const [bookings, total] = isPaginated
      ? await Promise.all([
          this.prisma.booking.findMany(bookingQuery),
          this.prisma.booking.count({
            where: where as Prisma.BookingWhereInput,
          }),
        ])
      : [await this.prisma.booking.findMany(bookingQuery), 0];

    const sanitizedBookings = bookings.map((b) => {
      const clean = sanitizeBookingForResponse(b, user.role);
      if (user.role === "STAFF" && staffRecord) {
        const isAssignedToMe = clean.staffId === staffRecord!.id;
        if (!isAssignedToMe) {
          return {
            ...clean,
            serviceAddress: null,
            issueDescription: null,
            customer: {
              id: clean.customer.id,
              name: "Customer",
              email: "",
              phone: null,
              avatarUrl: null,
            },
          };
        }
        return {
          ...clean,
          customer: {
            id: clean.customer.id,
            name: clean.customer.name,
            email: "",
            phone: clean.customer.phone,
            avatarUrl: clean.customer.avatarUrl,
          },
        };
      }
      return clean;
    });

    if (isPaginated) {
      return {
        bookings: sanitizedBookings,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      };
    }

    return { bookings: sanitizedBookings };
  }

  async createBooking(user: SessionUser, body: unknown, requestId?: string) {
    const log = createApiLogger("api.bookings", { requestId });
    const rl = this.rateLimitService.checkRateLimit(
      `booking:${user.id}`,
      10,
      60_000
    );
    if (!rl.allowed) {
      throw new AuthApiException("Too many booking requests", 429);
    }

    const parsed = bookingCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid booking details",
        400
      );
    }

    const {
      serviceId,
      startDate,
      timeSlot,
      bookedHours,
      staffId,
      savedAddressId,
      serviceAddress,
      servicePinCode,
      notes,
      issueDescription,
      serviceLatitude,
      serviceLongitude,
    } = parsed.data;

    const rawBody =
      body && typeof body === "object"
        ? (body as Record<string, unknown>)
        : {};
    const requestedDeliveryType =
      typeof rawBody.deliveryType === "string"
        ? rawBody.deliveryType.trim().toUpperCase()
        : undefined;

    let effectiveAddress = serviceAddress?.trim() || null;
    let effectivePinCode = servicePinCode?.trim() || null;
    let effectiveSavedAddressId: string | null = savedAddressId || null;
    let addressSnapshot: Record<string, unknown> | undefined = effectiveAddress
      ? { formatted: effectiveAddress, pinCode: effectivePinCode }
      : undefined;

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: {
        requiredSkills: { select: { skillId: true } },
        provider: {
          select: {
            id: true,
            name: true,
            email: true,
            isActive: true,
            isVerifiedProvider: true,
            servicePinCodes: true,
            workingHours: true,
            holidayDates: true,
            bookingBufferMinutes: true,
            minBookingNoticeMinutes: true,
            maxAdvanceBookingDays: true,
            timezone: true,
            travelCalculationMode: true,
            fixedTravelBufferMinutes: true,
            travelSafetyMarginMinutes: true,
            travelFallbackBufferMinutes: true,
          },
        },
      },
    });

    if (!service || service.status !== "PUBLISHED") {
      throw new AuthApiException("Service is not available", 404);
    }

    if (
      requestedDeliveryType !== undefined &&
      requestedDeliveryType !== service.deliveryType
    ) {
      throw new AuthApiException(
        "Delivery type cannot be modified by the customer.",
        400
      );
    }

    if (service.providerId === user.id) {
      throw new AuthApiException("You cannot book your own service.", 400);
    }

    if (!service.provider.isActive || !service.provider.isVerifiedProvider) {
      throw new AuthApiException(
        "This provider is not currently eligible to accept new bookings (verification pending or account suspended).",
        403
      );
    }

    let effectiveLat: number | null =
      serviceLatitude !== undefined &&
      serviceLongitude !== undefined &&
      isValidCoordinates({ lat: serviceLatitude, lon: serviceLongitude })
        ? serviceLatitude
        : null;
    let effectiveLon: number | null =
      effectiveLat !== null && serviceLongitude !== undefined
        ? serviceLongitude
        : null;

    if (service.deliveryType === "REMOTE") {
      effectiveAddress = null;
      effectivePinCode = null;
      effectiveSavedAddressId = null;
      addressSnapshot = undefined;
      effectiveLat = null;
      effectiveLon = null;
    } else {
      if (savedAddressId) {
        const savedAddr = await this.prisma.customerAddress.findUnique({
          where: { id: savedAddressId },
        });
        if (!savedAddr || savedAddr.userId !== user.id) {
          throw new AuthApiException("Saved address not found", 404);
        }
        effectiveAddress = formatCustomerAddress(savedAddr);
        effectivePinCode = savedAddr.pinCode;
        addressSnapshot = buildAddressSnapshot(savedAddr);
        if (
          isValidCoordinates({
            lat: savedAddr.latitude ?? undefined,
            lon: savedAddr.longitude ?? undefined,
          })
        ) {
          effectiveLat = savedAddr.latitude!;
          effectiveLon = savedAddr.longitude!;
        }
      }

      const pinCheck = isServiceAvailableInPinCode(
        effectivePinCode || "",
        service,
        service.provider
      );
      if (!pinCheck.available) {
        throw new AuthApiException(
          pinCheck.effectivePinCodes.length > 0
            ? `Service is not available in PIN code "${effectivePinCode || "missing"}". Supported PIN codes: ${pinCheck.effectivePinCodes.join(", ")}`
            : "This onsite service does not have valid PIN code coverage configured.",
          400
        );
      }
    }

    let assignedStaffUserId: string | null = null;
    let selectedStaff: {
      id: string;
      userId: string | null;
      workingHours: unknown;
      leaveDates: string[];
      serviceIds: string[];
    } | null = null;
    if (staffId) {
      const staffMember = await this.prisma.staffMember.findUnique({
        where: { id: staffId },
        select: {
          id: true,
          providerId: true,
          isActive: true,
          userId: true,
          workingHours: true,
          leaveDates: true,
          serviceIds: true,
          user: { select: { isActive: true } },
          approvedSkills: { select: { skillId: true } },
        },
      });
      if (!staffMember) {
        throw new AuthApiException(
          "Selected staff member is not active or does not belong to this provider.",
          400
        );
      }
      const elig = checkStaffServiceEligibility({
        staffProviderId: staffMember.providerId,
        serviceProviderId: service.providerId,
        staffIsActive: staffMember.isActive,
        staffUserIsActive: staffMember.user?.isActive ?? true,
        staffServiceIds: staffMember.serviceIds,
        staffApprovedSkillIds: staffMember.approvedSkills.map((s) => s.skillId),
        serviceId: service.id,
        serviceRequiredSkillIds: service.requiredSkills.map((r) => r.skillId),
      });
      if (!elig.eligible) {
        throw new AuthApiException(
          elig.reason || "Selected staff member is not eligible for this service.",
          400
        );
      }
      assignedStaffUserId = staffMember.userId;
      selectedStaff = staffMember;
    }

    const parsedDate = new Date(startDate);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AuthApiException("Invalid booking date", 400);
    }

    const commissionSetting = await this.prisma.platformSetting.findUnique({
      where: { key: "commissionRate" },
    });
    const commissionRate = Number(
      (commissionSetting?.value as { rate?: number } | null)?.rate ?? 10
    );

    const pricing = calculateBookingPricing({
      unitPrice: Number(service.price),
      priceType: service.priceType,
      durationMinutes: service.durationMinutes,
      bookedHours,
      commissionRate,
    });

    const { startAt, endAt, dayStart, dayEnd, dateKey } = computeBookingWindow(
      parsedDate,
      timeSlot,
      pricing.effectiveDurationMinutes
    );

    const scheduleCheck = validateSchedulingRules({
      startAt,
      endAt,
      dateKey,
      service: { id: service.id, openingHours: service.openingHours },
      provider: service.provider,
      staff: selectedStaff,
    });
    if (!scheduleCheck.ok) {
      throw new AuthApiException(scheduleCheck.error, scheduleCheck.status);
    }

    const bufferMinutes = service.provider.bookingBufferMinutes ?? 0;
    const initialStatus =
      service.priceType === "STARTING_FROM"
        ? "PENDING"
        : service.instantBooking
          ? "PAY_TO_CONFIRM"
          : "PENDING";
    const bookingNumber = `TS-${Date.now().toString().slice(-6)}-${Math.random()
      .toString(36)
      .substring(2, 5)
      .toUpperCase()}`;

    const { booking, outboxKeys } = await this.prisma.$transaction(
      async (tx) => {
        const providerStaff = await tx.staffMember.findMany({
          where: { providerId: service.providerId, isActive: true },
          select: {
            id: true,
            name: true,
            role: true,
            staffType: true,
            isActive: true,
            workingHours: true,
            leaveDates: true,
            serviceIds: true,
            user: { select: { isActive: true } },
            approvedSkills: { select: { skillId: true } },
          },
        });

        const requiredSkillIds = service.requiredSkills.map((r) => r.skillId);
        const totalActiveStaffCount = providerStaff.length;
        const qualifiedStaff = getServiceQualifiedStaff(providerStaff, {
          id: service.id,
          providerId: service.providerId,
          openingHours: service.openingHours,
          requiredSkillIds,
        });

        const lockStaffIds = qualifiedStaff.map((s) => s.id);
        if (staffId) lockStaffIds.push(staffId);

        await acquireCapacityLocksInTx(tx, {
          providerId: service.providerId,
          dateKey,
          isSoloProvider: totalActiveStaffCount === 0,
          staffIds: lockStaffIds,
        });

        const providerDayBookings = await tx.booking.findMany({
          where: {
            providerId: service.providerId,
            startDate: { gte: dayStart, lte: dayEnd },
            status: { notIn: ["CANCELLED", "EXPIRED"] },
          },
          select: {
            id: true,
            serviceId: true,
            staffId: true,
            capacityReservedStaffId: true,
            deliveryType: true,
            serviceLatitude: true,
            serviceLongitude: true,
            startDate: true,
            endDate: true,
            timeSlot: true,
            service: { select: { durationMinutes: true } },
          },
        });

        const txSelectedStaff = staffId
          ? providerStaff.find((s) => s.id === staffId) || null
          : null;

        const cap = await evaluateSlotCapacityWithTravel({
          startAt,
          endAt,
          dateKey,
          service: {
            id: service.id,
            deliveryType: service.deliveryType,
            providerId: service.providerId,
            openingHours: service.openingHours,
            requiredSkillIds,
          },
          provider: {
            ...service.provider,
            timezone: service.provider.timezone ?? "Asia/Kolkata",
          },
          totalActiveStaffCount,
          qualifiedStaff,
          dayBookings: providerDayBookings,
          selectedStaff: txSelectedStaff,
          proposedCoords:
            effectiveLat !== null && effectiveLon !== null
              ? { lat: effectiveLat, lon: effectiveLon }
              : null,
        });

        if (cap.availableCapacity <= 0) {
          throw new AuthApiException(
            staffId
              ? "Selected staff member is already booked for an overlapping time."
              : cap.unavailableReason ||
                  "This time slot is already booked. Please choose another time.",
            409
          );
        }

        const reservedStaffId =
          staffId || cap.isSoloProvider
            ? null
            : (cap.freeEligibleStaff[0]?.id ?? null);

        const createdBooking = await tx.booking.create({
          data: {
            bookingNumber,
            serviceId: service.id,
            customerId: user.id,
            providerId: service.providerId,
            staffId: staffId || null,
            capacityReservedStaffId: reservedStaffId,
            staffAssignmentStatus: staffId ? "PENDING" : "NONE",
            serviceAddress: effectiveAddress,
            servicePinCode: effectivePinCode,
            savedAddressId: effectiveSavedAddressId,
            serviceLatitude: effectiveLat,
            serviceLongitude: effectiveLon,
            deliveryType: service.deliveryType,
            ...(addressSnapshot
              ? { addressSnapshot: addressSnapshot as Prisma.InputJsonValue }
              : {}),
            status: initialStatus,
            paymentStatus: "UNPAID",
            startDate: startAt,
            endDate: endAt,
            timeSlot,
            currency: (
              service.currency ||
              process.env.DEFAULT_CURRENCY ||
              "INR"
            ).toUpperCase(),
            unitPrice: Number(service.price),
            totalPrice: pricing.totalPrice,
            platformFee: pricing.platformFee,
            providerEarnings: pricing.providerEarnings,
            notes: notes?.trim() || null,
            issueDescription: issueDescription?.trim() || null,
            statusHistory: [
              {
                status: initialStatus,
                actorId: user.id,
                actorRole: user.role,
                note:
                  service.priceType === "STARTING_FROM"
                    ? "Estimate requested (Starting-From pricing subject to provider confirmation)"
                    : "Booking created",
                at: new Date().toISOString(),
              },
            ],
          },
          include: {
            service: { select: { id: true, title: true, slug: true } },
          },
        });

        const events: OutboxEventInput[] = [
          {
            idempotencyKey: `booking:created:${createdBooking.id}:provider:${service.providerId}`,
            eventType: "BOOKING_CREATED",
            recipientId: service.providerId,
            title: "New Booking Request",
            body: `${user.name} requested ${service.title} on ${parsedDate.toDateString()} at ${timeSlot}.`,
            notificationType: "BOOKING",
            link: "/dashboard?tab=bookings",
            metadata: { bookingId: createdBooking.id, bookingNumber },
          },
        ];

        if (assignedStaffUserId) {
          events.push({
            idempotencyKey: `booking:created:${createdBooking.id}:staff:${assignedStaffUserId}`,
            eventType: "STAFF_ASSIGNED",
            recipientId: assignedStaffUserId,
            title: "New Job Assigned",
            body: `You were assigned booking ${bookingNumber} (${service.title}) on ${parsedDate.toDateString()} at ${timeSlot}.`,
            notificationType: "BOOKING",
            link: "/dashboard?tab=bookings",
            metadata: { bookingId: createdBooking.id, bookingNumber },
          });
        }

        await enqueueOutboxEvents(tx, events);
        return {
          booking: createdBooking,
          outboxKeys: events.map((e) => e.idempotencyKey),
        };
      }
    );

    await dispatchOutboxBestEffort(this.prisma, outboxKeys);

    const env = loadApiEnv();
    void this.mailService
      .sendEmail({
        to: user.email,
        subject: `Booking Request Received — ${bookingNumber}`,
        title: "Booking Confirmation",
        bodyHtml: `<p>Your booking for <strong>${service.title}</strong> on ${parsedDate.toDateString()} at ${timeSlot} has been created (${initialStatus}).</p>`,
        cta: {
          label: "View Booking",
          url: `${env.appUrl}/dashboard?tab=bookings`,
        },
      })
      .catch(() => {});

    void this.mailService
      .sendEmail({
        to: service.provider.email,
        subject: `New Booking Request — ${bookingNumber}`,
        title: "New Booking Received",
        bodyHtml: `<p>${user.name} booked <strong>${service.title}</strong> for ${parsedDate.toDateString()} at ${timeSlot}.</p>`,
        cta: {
          label: "Manage Bookings",
          url: `${env.appUrl}/dashboard?tab=bookings`,
        },
      })
      .catch(() => {});

    log.info(
      {
        event: "booking_created",
        bookingId: booking.id,
        serviceId: service.id,
        customerId: user.id,
        providerId: service.providerId,
      },
      "Booking created"
    );

    return { booking: sanitizeBookingForResponse(booking, user.role) };
  }

  async getBookingById(user: SessionUser, id: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        service: {
          select: {
            id: true,
            title: true,
            slug: true,
            price: true,
            priceType: true,
            durationMinutes: true,
            city: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        provider: {
          select: {
            id: true,
            name: true,
            businessName: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        staff: {
          select: { id: true, name: true, role: true, phone: true, email: true },
        },
        review: {
          select: { id: true, rating: true, comment: true, reply: true },
        },
        staffOffers: {
          orderBy: { createdAt: "desc" as const },
          select: {
            id: true,
            staffMemberId: true,
            attempt: true,
            status: true,
            expiresAt: true,
            respondedAt: true,
            rejectionReason: true,
            staffMember: {
              select: { id: true, name: true, staffType: true },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new AuthApiException("Booking not found", 404);
    }

    const isCustomer = booking.customerId === user.id;
    const isProvider = booking.providerId === user.id;
    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    const myStaff =
      user.role === "STAFF"
        ? await this.prisma.staffMember.findFirst({
            where: {
              userId: user.id,
              providerId: booking.providerId,
              isActive: true,
            },
            select: { id: true, providerId: true },
          })
        : null;
    const isAssignedStaff = Boolean(
      myStaff && booking.staffId && booking.staffId === myStaff.id
    );
    const isAutoOfferedStaff = Boolean(
      myStaff &&
        booking.staffId === null &&
        booking.staffOffers?.some(
          (o) => o.staffMemberId === myStaff.id && o.status === "PENDING"
        ) &&
        !["COMPLETED", "CANCELLED", "EXPIRED"].includes(booking.status)
    );
    const isEligibleOfferStaff =
      Boolean(
        myStaff &&
          booking.staffId === null &&
          booking.staffAssignmentStatus === "OFFERED" &&
          !["COMPLETED", "CANCELLED", "EXPIRED"].includes(booking.status)
      ) || isAutoOfferedStaff;

    if (
      !isCustomer &&
      !isProvider &&
      !isAdmin &&
      !isAssignedStaff &&
      !isEligibleOfferStaff
    ) {
      throw new AuthApiException("Forbidden", 403);
    }

    const maskCustomerForOffer =
      isEligibleOfferStaff &&
      !isAssignedStaff &&
      !isCustomer &&
      !isProvider &&
      !isAdmin;

    const notifications = await this.prisma.notification.findMany({
      where: {
        userId: user.id,
        OR: [
          { body: { contains: booking.bookingNumber } },
          { title: { contains: booking.bookingNumber } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        body: true,
        type: true,
        isRead: true,
        createdAt: true,
      },
    });

    const cleanBooking = sanitizeBookingForResponse(booking, user.role);
    const responseBooking = maskCustomerForOffer
      ? {
          ...cleanBooking,
          serviceAddress: null,
          issueDescription: null,
          addressSnapshot: cleanBooking.servicePinCode
            ? { pinCode: cleanBooking.servicePinCode }
            : null,
          customer: {
            id: cleanBooking.customer.id,
            name: cleanBooking.customer.name,
            email: null,
            phone: null,
            avatarUrl: null,
          },
        }
      : cleanBooking;

    return {
      booking: responseBooking,
      notifications,
      accessContext: {
        isCustomer,
        isProvider,
        isAdmin,
        isAssignedStaff,
        isEligibleOfferStaff,
        customerContactMasked: maskCustomerForOffer,
      },
    };
  }

  async updateBooking(user: SessionUser, id: string, body: unknown) {
    const parsed = bookingStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid status update",
        400
      );
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        service: {
          select: {
            id: true,
            title: true,
            deliveryType: true,
            durationMinutes: true,
            openingHours: true,
            servicePinCodes: true,
            inheritProviderPinCodes: true,
            requiredSkills: { select: { skillId: true } },
          },
        },
        provider: {
          select: {
            id: true,
            name: true,
            servicePinCodes: true,
            workingHours: true,
            holidayDates: true,
            bookingBufferMinutes: true,
            minBookingNoticeMinutes: true,
            maxAdvanceBookingDays: true,
            timezone: true,
            staffAssignmentMode: true,
            initialOfferDelayMinutes: true,
            staffOfferTimeoutMinutes: true,
            travelCalculationMode: true,
            fixedTravelBufferMinutes: true,
            travelSafetyMarginMinutes: true,
            travelFallbackBufferMinutes: true,
          },
        },
        customer: { select: { email: true, name: true } },
        staffOffers: {
          where: { status: "PENDING" },
          select: {
            id: true,
            staffMemberId: true,
            status: true,
            expiresAt: true,
            attempt: true,
          },
        },
      },
    });

    if (!booking) {
      throw new AuthApiException("Booking not found", 404);
    }

    const isCustomer = booking.customerId === user.id;
    const isProvider = booking.providerId === user.id;
    const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    const myStaff =
      user.role === "STAFF"
        ? await this.prisma.staffMember.findFirst({
            where: {
              userId: user.id,
              providerId: booking.providerId,
              isActive: true,
            },
            select: {
              id: true,
              providerId: true,
              name: true,
              workingHours: true,
              leaveDates: true,
              serviceIds: true,
              approvedSkills: { select: { skillId: true } },
            },
          })
        : null;
    const isAssignedStaff = Boolean(
      myStaff && booking.staffId && booking.staffId === myStaff.id
    );
    const isAutoOfferedStaff = Boolean(
      myStaff &&
        booking.staffId === null &&
        parsed.data.staffAction &&
        booking.staffOffers.some(
          (o) => o.staffMemberId === myStaff.id && o.status === "PENDING"
        )
    );
    const isEligibleOfferStaff =
      Boolean(
        myStaff &&
          booking.staffId === null &&
          booking.staffAssignmentStatus === "OFFERED" &&
          parsed.data.staffAction
      ) || isAutoOfferedStaff;

    if (
      myStaff &&
      !isAssignedStaff &&
      parsed.data.staffAction === "ACCEPT" &&
      booking.staffAssignmentStatus === "ACCEPTED"
    ) {
      throw new AuthApiException(
        "This job has already been accepted by another staff member.",
        409
      );
    }

    if (
      !isCustomer &&
      !isProvider &&
      !isAdmin &&
      !isAssignedStaff &&
      !isEligibleOfferStaff
    ) {
      throw new AuthApiException("Forbidden", 403);
    }

    const rawNextStatus = parsed.data.status;
    const confirmationMethod = parsed.data.confirmationMethod;
    const confirmationNote = parsed.data.confirmationNote;
    const staffAction = parsed.data.staffAction;
    const staffOfferAction = parsed.data.staffOfferAction;
    const cancelAutoOffers = Boolean(parsed.data.cancelAutoOffers);
    const isReschedule = Boolean(parsed.data.startDate && parsed.data.timeSlot);
    const isStaffAssign = parsed.data.staffId !== undefined;

    if (cancelAutoOffers && !isProvider && !isAdmin) {
      throw new AuthApiException("Forbidden", 403);
    }

    if (confirmationMethod && !isProvider && !isAdmin) {
      throw new AuthApiException("Forbidden", 403);
    }
    if (confirmationNote && !isProvider && !isAdmin) {
      throw new AuthApiException("Forbidden", 403);
    }

    if (staffOfferAction && !isProvider && !isAdmin) {
      throw new AuthApiException(
        "Only the owning provider or admin can offer bookings to staff.",
        403
      );
    }

    if (staffAction && !isAssignedStaff && !isEligibleOfferStaff) {
      throw new AuthApiException(
        "Only eligible assigned or offered staff can accept or reject this job.",
        403
      );
    }

    if (
      (staffAction || staffOfferAction) &&
      ["COMPLETED", "CANCELLED", "EXPIRED"].includes(booking.status)
    ) {
      throw new AuthApiException(
        "Cannot change staff assignments on a completed or cancelled booking.",
        409
      );
    }

    const nextStatus = rawNextStatus
      ? rawNextStatus === "APPROVED" && booking.paymentStatus !== "PAID"
        ? "PAY_TO_CONFIRM"
        : rawNextStatus
      : booking.status;

    if (
      confirmationMethod &&
      nextStatus !== "CONFIRMED" &&
      booking.status !== "CONFIRMED"
    ) {
      throw new AuthApiException(
        "Confirmation method can only be recorded when confirming a booking.",
        400
      );
    }

    const isConfirming =
      nextStatus === "CONFIRMED" && booking.status !== "CONFIRMED";

    if (
      nextStatus === "CONFIRMED" &&
      ["CANCELLED", "EXPIRED", "COMPLETED"].includes(booking.status)
    ) {
      throw new AuthApiException(
        "Cannot confirm a booking that is already cancelled, expired, or completed.",
        409
      );
    }

    // Idempotent duplicate confirmation
    if (
      rawNextStatus === "CONFIRMED" &&
      booking.status === "CONFIRMED" &&
      !isReschedule &&
      !isStaffAssign &&
      !staffAction &&
      !staffOfferAction
    ) {
      return { booking: sanitizeBookingForResponse(booking, user.role) };
    }

    if (
      (isAssignedStaff || isEligibleOfferStaff) &&
      !isProvider &&
      !isAdmin &&
      rawNextStatus &&
      !["IN_PROGRESS", "COMPLETED"].includes(nextStatus)
    ) {
      throw new AuthApiException(
        "Staff can only update assigned bookings to IN_PROGRESS or COMPLETED.",
        403
      );
    }

    if (isCustomer && !isProvider && !isAdmin) {
      if (isStaffAssign || staffAction || staffOfferAction) {
        throw new AuthApiException(
          "Customers cannot assign or respond as staff.",
          403
        );
      }
      if (rawNextStatus && rawNextStatus !== "CANCELLED") {
        throw new AuthApiException(
          "Customers can only cancel or reschedule their bookings.",
          403
        );
      }
    }

    if (isReschedule && ["COMPLETED", "CANCELLED"].includes(booking.status)) {
      throw new AuthApiException(
        "Completed or cancelled bookings cannot be rescheduled.",
        400
      );
    }

    if (
      rawNextStatus &&
      ["COMPLETED", "CANCELLED"].includes(booking.status) &&
      rawNextStatus !== booking.status
    ) {
      throw new AuthApiException(
        `Cannot transition a ${booking.status} booking to ${rawNextStatus}.`,
        409
      );
    }

    if (
      rawNextStatus &&
      ["PAID", "IN_PROGRESS", "COMPLETED"].includes(nextStatus) &&
      booking.paymentStatus !== "PAID"
    ) {
      throw new AuthApiException(
        "Unpaid bookings cannot be marked paid, in progress, or completed without payment verification.",
        409
      );
    }

    if (
      parsed.data.servicePinCode !== undefined &&
      parsed.data.servicePinCode !== ""
    ) {
      const pinCheck = isServiceAvailableInPinCode(
        parsed.data.servicePinCode,
        booking.service,
        booking.provider
      );
      if (!pinCheck.available) {
        throw new AuthApiException(
          `Service is not available in PIN code "${parsed.data.servicePinCode}". Supported PIN codes: ${pinCheck.effectivePinCodes.join(", ")}`,
          400
        );
      }
    }

    let validatedStaff: {
      id: string;
      providerId: string;
      isActive: boolean;
      userId: string | null;
      name: string;
      workingHours: unknown;
      leaveDates: string[];
      serviceIds: string[];
      approvedSkills: { skillId: string }[];
      user?: { isActive: boolean } | null;
    } | null = null;
    if (isStaffAssign) {
      if (!isProvider && !isAdmin) {
        throw new AuthApiException(
          "Only the owning provider or admin can assign staff.",
          403
        );
      }
      if (parsed.data.staffId) {
        const s = await this.prisma.staffMember.findUnique({
          where: { id: parsed.data.staffId },
          select: {
            id: true,
            providerId: true,
            isActive: true,
            userId: true,
            name: true,
            workingHours: true,
            leaveDates: true,
            serviceIds: true,
            user: { select: { isActive: true } },
            approvedSkills: { select: { skillId: true } },
          },
        });
        if (!s || s.providerId !== booking.providerId) {
          throw new AuthApiException(
            "Selected staff member does not belong to this booking's provider.",
            403
          );
        }
        if (!s.isActive) {
          throw new AuthApiException(
            "Inactive staff members cannot be assigned to bookings.",
            400
          );
        }
        validatedStaff = s;
      }
    }

    let nextStartDate = booking.startDate;
    let nextEndDate = booking.endDate;
    let nextTimeSlot = booking.timeSlot;
    if (isReschedule) {
      const d = new Date(parsed.data.startDate!);
      if (Number.isNaN(d.getTime())) {
        throw new AuthApiException("Invalid reschedule date", 400);
      }
      const duration =
        booking.endDate &&
        booking.endDate.getTime() > booking.startDate.getTime()
          ? Math.round(
              (booking.endDate.getTime() - booking.startDate.getTime()) / 60_000
            )
          : booking.service.durationMinutes || 60;
      const win = computeBookingWindow(d, parsed.data.timeSlot!, duration);
      const scheduleCheck = validateSchedulingRules({
        startAt: win.startAt,
        endAt: win.endAt,
        dateKey: win.dateKey,
        service: {
          id: booking.service.id,
          openingHours: booking.service.openingHours,
        },
        provider: booking.provider,
        staff: validatedStaff,
      });
      if (!scheduleCheck.ok) {
        throw new AuthApiException(scheduleCheck.error, scheduleCheck.status);
      }
      nextStartDate = win.startAt;
      nextEndDate = win.endAt;
      nextTimeSlot = parsed.data.timeSlot!;
    }

    if (staffAction === "ACCEPT" && myStaff) {
      const acceptWin = getExistingBookingWindow(
        {
          startDate: nextStartDate,
          endDate: nextEndDate,
          timeSlot: nextTimeSlot,
        },
        booking.service.durationMinutes || 60
      );
      const acceptDateKey = `${acceptWin.startAt.getFullYear()}-${String(
        acceptWin.startAt.getMonth() + 1
      ).padStart(2, "0")}-${String(acceptWin.startAt.getDate()).padStart(
        2,
        "0"
      )}`;
      if ((myStaff.leaveDates ?? []).includes(acceptDateKey)) {
        throw new AuthApiException(
          "You are marked on leave on this booking date.",
          409
        );
      }
      const elig = checkStaffServiceEligibility({
        staffProviderId: myStaff.providerId,
        serviceProviderId: booking.providerId,
        staffIsActive: true,
        staffServiceIds: myStaff.serviceIds,
        staffApprovedSkillIds: myStaff.approvedSkills.map((sk) => sk.skillId),
        serviceId: booking.service.id,
        serviceRequiredSkillIds: booking.service.requiredSkills.map((r) => r.skillId),
      });
      if (!elig.eligible) {
        throw new AuthApiException(
          elig.reason || "You are not assigned to perform this service.",
          403
        );
      }
    }

    if (validatedStaff && !isReschedule) {
      const assignWin = getExistingBookingWindow(
        {
          startDate: nextStartDate,
          endDate: nextEndDate,
          timeSlot: nextTimeSlot,
        },
        booking.service.durationMinutes || 60
      );
      const assignDateKey = assignWin.startAt.toISOString().slice(0, 10);
      if ((validatedStaff.leaveDates ?? []).includes(assignDateKey)) {
        throw new AuthApiException(
          "Selected staff member is on leave on this date.",
          409
        );
      }
      const elig = checkStaffServiceEligibility({
        staffProviderId: validatedStaff.providerId,
        serviceProviderId: booking.providerId,
        staffIsActive: validatedStaff.isActive,
        staffUserIsActive: validatedStaff.user?.isActive ?? true,
        staffServiceIds: validatedStaff.serviceIds,
        staffApprovedSkillIds: validatedStaff.approvedSkills.map((sk) => sk.skillId),
        serviceId: booking.service.id,
        serviceRequiredSkillIds: booking.service.requiredSkills.map((r) => r.skillId),
      });
      if (!elig.eligible) {
        throw new AuthApiException(
          elig.reason || "Selected staff member is not assigned to perform this service.",
          400
        );
      }
    }

    const existingHistory = Array.isArray(booking.statusHistory)
      ? (booking.statusHistory as Record<string, unknown>[])
      : [];
    const historyNote = staffOfferAction
      ? staffOfferAction === "OFFER"
        ? "Offered booking to eligible provider staff"
        : "Job offer cancelled by provider"
      : staffAction
        ? staffAction === "ACCEPT"
          ? `Staff ${myStaff?.name || ""} accepted ${
              booking.staffAssignmentStatus === "OFFERED"
                ? "offered job"
                : "assignment"
            }`
          : `Staff ${myStaff?.name || ""} declined ${
              booking.staffAssignmentStatus === "OFFERED"
                ? "offer"
                : "assignment"
            }${
              parsed.data.staffRejectionReason
                ? `: ${parsed.data.staffRejectionReason}`
                : ""
            }`
        : isStaffAssign
          ? validatedStaff
            ? `Assigned staff ${validatedStaff.name}`
            : "Staff unassigned"
          : isReschedule
            ? `Rescheduled to ${nextStartDate
                .toISOString()
                .slice(0, 10)} ${nextTimeSlot}`
            : isConfirming
              ? confirmationMethod
                ? `Appointment confirmed by provider via ${confirmationMethod}`
                : "Appointment confirmed by provider"
              : `Status changed to ${nextStatus}`;

    const nextAssignmentStatus = staffOfferAction
      ? staffOfferAction === "OFFER"
        ? "OFFERED"
        : "NONE"
      : staffAction
        ? staffAction === "ACCEPT"
          ? "ACCEPTED"
          : booking.staffAssignmentStatus === "OFFERED"
            ? "OFFERED"
            : "REJECTED"
        : isStaffAssign
          ? validatedStaff
            ? "PENDING"
            : "NONE"
          : booking.staffAssignmentStatus;

    const nextHistory = [
      ...existingHistory,
      {
        status: nextStatus,
        staffAssignmentStatus: nextAssignmentStatus,
        ...(isConfirming && confirmationMethod ? { confirmationMethod } : {}),
        ...(isConfirming && confirmationNote
          ? { internalNote: confirmationNote }
          : {}),
        actorId: user.id,
        actorRole: user.role,
        note: historyNote,
        at: new Date().toISOString(),
      },
    ] as Prisma.InputJsonValue;

    const bufferMinutes = booking.provider.bookingBufferMinutes ?? 0;
    const eventTs = Date.now();
    const { updated, outboxKeys } = await this.prisma.$transaction(
      async (tx) => {
        const targetWin = getExistingBookingWindow(
          {
            startDate: nextStartDate,
            endDate: nextEndDate,
            timeSlot: nextTimeSlot,
          },
          booking.service.durationMinutes || 60
        );
        const dayStart = new Date(targetWin.startAt);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(targetWin.startAt);
        dayEnd.setHours(23, 59, 59, 999);
        const dateKey = dayStart.toISOString().slice(0, 10);

        let rescheduleReservedStaffId: string | null | undefined;
        if (isReschedule && nextTimeSlot) {
          const effectiveStaffId = validatedStaff
            ? validatedStaff.id
            : booking.staffId;
          const providerStaff = await tx.staffMember.findMany({
            where: { providerId: booking.providerId, isActive: true },
            select: {
              id: true,
              name: true,
              role: true,
              staffType: true,
              isActive: true,
              workingHours: true,
              leaveDates: true,
              serviceIds: true,
              user: { select: { isActive: true } },
              approvedSkills: { select: { skillId: true } },
            },
          });
          const requiredSkillIds = booking.service.requiredSkills.map(
            (r) => r.skillId
          );
          const totalActiveStaffCount = providerStaff.length;
          const qualifiedStaff = getServiceQualifiedStaff(providerStaff, {
            id: booking.service.id,
            providerId: booking.providerId,
            openingHours: booking.service.openingHours,
            requiredSkillIds,
          });
          const lockStaffIds = qualifiedStaff.map((s) => s.id);
          if (effectiveStaffId) lockStaffIds.push(effectiveStaffId);

          await acquireCapacityLocksInTx(tx, {
            providerId: booking.providerId,
            dateKey,
            isSoloProvider: totalActiveStaffCount === 0,
            staffIds: lockStaffIds,
          });

          const providerDayBookings = await tx.booking.findMany({
            where: {
              id: { not: booking.id },
              providerId: booking.providerId,
              startDate: { gte: dayStart, lte: dayEnd },
              status: { notIn: ["CANCELLED", "EXPIRED"] },
            },
            select: {
              id: true,
              serviceId: true,
              staffId: true,
              capacityReservedStaffId: true,
              deliveryType: true,
              serviceLatitude: true,
              serviceLongitude: true,
              startDate: true,
              endDate: true,
              timeSlot: true,
              service: { select: { durationMinutes: true } },
            },
          });

          const txSelectedStaff = effectiveStaffId
            ? providerStaff.find((s) => s.id === effectiveStaffId) || null
            : null;

          const cap = await evaluateSlotCapacityWithTravel({
            startAt: targetWin.startAt,
            endAt: targetWin.endAt,
            dateKey,
            service: {
              id: booking.service.id,
              deliveryType: booking.service.deliveryType,
              providerId: booking.providerId,
              openingHours: booking.service.openingHours,
              requiredSkillIds,
            },
            provider: {
              ...booking.provider,
              timezone: booking.provider.timezone ?? "Asia/Kolkata",
            },
            totalActiveStaffCount,
            qualifiedStaff,
            dayBookings: providerDayBookings,
            selectedStaff: txSelectedStaff,
            proposedCoords:
              booking.serviceLatitude !== null &&
              booking.serviceLongitude !== null &&
              isValidCoordinates({
                lat: booking.serviceLatitude,
                lon: booking.serviceLongitude,
              })
                ? { lat: booking.serviceLatitude, lon: booking.serviceLongitude }
                : null,
            excludeBookingId: booking.id,
          });

          if (cap.availableCapacity <= 0) {
            throw new AuthApiException(
              cap.unavailableReason ||
                "Selected time slot is already booked. Please choose another.",
              409
            );
          }

          rescheduleReservedStaffId =
            !effectiveStaffId && !cap.isSoloProvider
              ? (cap.freeEligibleStaff[0]?.id ?? null)
              : null;
        }

        const staffToCheck =
          staffAction === "ACCEPT" && myStaff
            ? myStaff.id
            : isStaffAssign && validatedStaff
              ? validatedStaff.id
              : isReschedule && booking.staffId
                ? booking.staffId
                : null;

        if (staffToCheck) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`staff:${staffToCheck}:${dateKey}`}))`;
          const staffBookings = await tx.booking.findMany({
            where: {
              id: { not: booking.id },
              staffId: staffToCheck,
              startDate: { gte: dayStart, lte: dayEnd },
              status: { notIn: ["CANCELLED", "EXPIRED"] },
            },
            select: {
              id: true,
              startDate: true,
              endDate: true,
              timeSlot: true,
              service: { select: { durationMinutes: true } },
            },
          });
          const staffBusy = staffBookings.some((b) => {
            const w = getExistingBookingWindow(b, b.service.durationMinutes);
            return intervalsOverlap(
              targetWin.startAt,
              targetWin.endAt,
              w.startAt,
              w.endAt,
              bufferMinutes
            );
          });
          if (staffBusy) {
            throw new AuthApiException(
              "This staff member already has an overlapping booking at that time.",
              409
            );
          }

          const staffTravelBookings = await tx.booking.findMany({
            where: {
              id: { not: booking.id },
              providerId: booking.providerId,
              OR: [
                { staffId: staffToCheck },
                { capacityReservedStaffId: staffToCheck },
              ],
              startDate: { gte: dayStart, lte: dayEnd },
              status: { notIn: ["CANCELLED", "EXPIRED"] },
            },
            select: {
              id: true,
              staffId: true,
              capacityReservedStaffId: true,
              deliveryType: true,
              serviceLatitude: true,
              serviceLongitude: true,
              startDate: true,
              endDate: true,
              timeSlot: true,
              service: { select: { durationMinutes: true } },
            },
          });

          const travelRes = await validateStaffTravelItinerary({
            staffId: staffToCheck,
            staffDayBookings: staffTravelBookings,
            proposed: {
              startAt: targetWin.startAt,
              endAt: targetWin.endAt,
              deliveryType: booking.service.deliveryType,
              coords:
                booking.serviceLatitude !== null &&
                booking.serviceLongitude !== null &&
                isValidCoordinates({
                  lat: booking.serviceLatitude,
                  lon: booking.serviceLongitude,
                })
                  ? {
                      lat: booking.serviceLatitude,
                      lon: booking.serviceLongitude,
                    }
                  : null,
            },
            travelConfig: {
              travelCalculationMode:
                booking.provider.travelCalculationMode ?? "FIXED",
              fixedTravelBufferMinutes:
                booking.provider.fixedTravelBufferMinutes ?? 30,
              travelSafetyMarginMinutes:
                booking.provider.travelSafetyMarginMinutes ?? 15,
              travelFallbackBufferMinutes:
                booking.provider.travelFallbackBufferMinutes ?? 60,
            },
            excludeBookingId: booking.id,
          });
          if (!travelRes.ok) {
            throw new AuthApiException(
              travelRes.reason ||
                "Selected staff has insufficient travel time for this appointment.",
              409
            );
          }
        }

        let txBooking;
        const autoOfferOutboxEvents: OutboxEventInput[] = [];
        const nowTx = new Date();
        if (staffAction && isAutoOfferedStaff) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auto_offer:${id}`}))`;
          const pendingOffer = await tx.staffBookingOffer.findFirst({
            where: {
              ...(parsed.data.staffOfferId
                ? { id: parsed.data.staffOfferId }
                : {}),
              bookingId: id,
              staffMemberId: myStaff!.id,
              status: "PENDING",
            },
          });
          if (!pendingOffer || pendingOffer.expiresAt <= nowTx) {
            throw new AuthApiException(
              "This booking offer is no longer pending or has expired.",
              409
            );
          }

          if (staffAction === "ACCEPT") {
            const elig = checkStaffServiceEligibility({
              staffProviderId: booking.providerId,
              serviceProviderId: booking.providerId,
              staffIsActive: true,
              staffUserIsActive: true,
              staffServiceIds: myStaff!.serviceIds,
              staffApprovedSkillIds: myStaff!.approvedSkills.map(
                (sk) => sk.skillId
              ),
              serviceId: booking.service.id,
              serviceRequiredSkillIds: booking.service.requiredSkills.map(
                (r) => r.skillId
              ),
            });
            if (!elig.eligible) {
              throw new AuthApiException(
                elig.reason || "You are not eligible for this service.",
                409
              );
            }
            const schedCheck = validateSchedulingRules({
              startAt: targetWin.startAt,
              endAt: targetWin.endAt,
              dateKey,
              service: {
                id: booking.service.id,
                openingHours: booking.service.openingHours,
              },
              provider: booking.provider,
              staff: myStaff,
            });
            if (!schedCheck.ok) {
              throw new AuthApiException(schedCheck.error, 409);
            }

            const guard = await tx.booking.updateMany({
              where: {
                id,
                providerId: myStaff!.providerId,
                staffId: null,
                status: { in: ["CONFIRMED", "PAID"] },
              },
              data: {
                staffId: myStaff!.id,
                capacityReservedStaffId: null,
                staffAssignmentStatus: "ACCEPTED",
                autoOfferStatus: "ACCEPTED",
                autoOfferScheduledAt: null,
                staffRejectionReason: null,
                statusHistory: nextHistory,
              },
            });
            if (guard.count === 0) {
              throw new AuthApiException(
                "This booking has already been claimed by another staff member.",
                409
              );
            }

            await tx.staffBookingOffer.update({
              where: { id: pendingOffer.id },
              data: { status: "ACCEPTED", respondedAt: nowTx },
            });

            const otherPending = await tx.staffBookingOffer.findMany({
              where: {
                bookingId: id,
                id: { not: pendingOffer.id },
                status: "PENDING",
              },
              include: { staffMember: { select: { userId: true } } },
            });
            if (otherPending.length > 0) {
              await tx.staffBookingOffer.updateMany({
                where: { id: { in: otherPending.map((o) => o.id) } },
                data: { status: "WITHDRAWN", respondedAt: nowTx },
              });
              for (const wo of otherPending) {
                if (wo.staffMember.userId) {
                  autoOfferOutboxEvents.push({
                    idempotencyKey: `staff_offer:withdrawn:${wo.id}`,
                    eventType: "STAFF_BOOKING_OFFER_WITHDRAWN",
                    recipientId: wo.staffMember.userId,
                    title: `Offer Withdrawn — ${booking.bookingNumber}`,
                    body: `Booking ${booking.bookingNumber} (${booking.service.title}) was accepted by another staff member.`,
                    notificationType: "BOOKING",
                    link: "/dashboard?tab=bookings",
                  });
                }
              }
            }

            autoOfferOutboxEvents.push({
              idempotencyKey: `staff_offer:accepted:${pendingOffer.id}`,
              eventType: "STAFF_BOOKING_OFFER_ACCEPTED",
              recipientId: booking.providerId,
              title: `Offer Accepted — ${booking.bookingNumber}`,
              body: `${myStaff?.name || "Staff"} accepted ${booking.service.title}.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });
            autoOfferOutboxEvents.push({
              idempotencyKey: `booking:${booking.id}:staffConfirmedCustomer:${eventTs}`,
              eventType: "STAFF_CONFIRMED_CUSTOMER",
              recipientId: booking.customerId,
              title: `Staff Confirmed for ${booking.bookingNumber}`,
              body: `${myStaff?.name || "A technician"} has confirmed your ${booking.service.title} appointment.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });
            txBooking = await tx.booking.findUniqueOrThrow({ where: { id } });
          } else {
            const rejReason =
              parsed.data.staffRejectionReason?.trim() || "Declined by staff";
            await tx.staffBookingOffer.update({
              where: { id: pendingOffer.id },
              data: {
                status: "REJECTED",
                respondedAt: nowTx,
                rejectionReason: rejReason,
              },
            });
            autoOfferOutboxEvents.push({
              idempotencyKey: `staff_offer:rejected:${pendingOffer.id}`,
              eventType: "STAFF_BOOKING_OFFER_REJECTED",
              recipientId: booking.providerId,
              title: `Offer Declined — ${booking.bookingNumber}`,
              body: `${myStaff?.name || "Staff"} declined ${booking.service.title}: ${rejReason}.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });

            const remainingPending = await tx.staffBookingOffer.count({
              where: { bookingId: id, status: "PENDING" },
            });
            if (remainingPending === 0) {
              const allPrior = await tx.staffBookingOffer.findMany({
                where: { bookingId: id },
                select: { staffMemberId: true },
              });
              const priorSet = new Set(allPrior.map((o) => o.staffMemberId));
              const providerStaff = await tx.staffMember.findMany({
                where: { providerId: booking.providerId, isActive: true },
                select: {
                  id: true,
                  name: true,
                  role: true,
                  staffType: true,
                  isActive: true,
                  userId: true,
                  workingHours: true,
                  leaveDates: true,
                  serviceIds: true,
                  user: { select: { isActive: true } },
                  approvedSkills: { select: { skillId: true } },
                },
                orderBy: { id: "asc" },
              });
              const reqSkillIds = booking.service.requiredSkills.map(
                (r) => r.skillId
              );
              const qualified = getServiceQualifiedStaff(providerStaff, {
                id: booking.service.id,
                providerId: booking.providerId,
                openingHours: booking.service.openingHours,
                requiredSkillIds: reqSkillIds,
              });
              const dayBookings = await tx.booking.findMany({
                where: {
                  id: { not: booking.id },
                  providerId: booking.providerId,
                  startDate: { gte: dayStart, lte: dayEnd },
                  status: { notIn: ["CANCELLED", "EXPIRED"] },
                },
                select: {
                  id: true,
                  serviceId: true,
                  staffId: true,
                  capacityReservedStaffId: true,
                  startDate: true,
                  endDate: true,
                  timeSlot: true,
                  service: { select: { durationMinutes: true } },
                },
              });
              const cap = evaluateSlotCapacity({
                startAt: targetWin.startAt,
                endAt: targetWin.endAt,
                dateKey,
                service: {
                  id: booking.service.id,
                  providerId: booking.providerId,
                  openingHours: booking.service.openingHours,
                  requiredSkillIds: reqSkillIds,
                },
                provider: {
                  ...booking.provider,
                  timezone: booking.provider.timezone ?? "Asia/Kolkata",
                },
                totalActiveStaffCount: providerStaff.length,
                qualifiedStaff: qualified,
                dayBookings,
                excludeBookingId: booking.id,
              });
              const freshCandidates = cap.freeEligibleStaff.filter(
                (s) => !priorSet.has(s.id)
              );
              if (freshCandidates.length > 0) {
                const nextAttempt = (booking.autoOfferAttempt ?? 0) + 1;
                const timeoutMin = Math.max(
                  1,
                  booking.provider.staffOfferTimeoutMinutes || 5
                );
                const expiresAt = new Date(
                  nowTx.getTime() + timeoutMin * 60_000
                );
                for (const fc of freshCandidates) {
                  await tx.staffBookingOffer.upsert({
                    where: {
                      bookingId_staffMemberId_attempt: {
                        bookingId: id,
                        staffMemberId: fc.id,
                        attempt: nextAttempt,
                      },
                    },
                    create: {
                      bookingId: id,
                      staffMemberId: fc.id,
                      providerId: booking.providerId,
                      attempt: nextAttempt,
                      status: "PENDING",
                      expiresAt,
                    },
                    update: {},
                  });
                  const fullFc = providerStaff.find((p) => p.id === fc.id);
                  if (fullFc?.userId) {
                    autoOfferOutboxEvents.push({
                      idempotencyKey: `staff_offer:created:${id}:${fc.id}:attempt:${nextAttempt}`,
                      eventType: "STAFF_BOOKING_OFFER_CREATED",
                      recipientId: fullFc.userId,
                      title: `New Booking Offer — ${booking.bookingNumber}`,
                      body: `${booking.service.title} on ${dateKey} at ${nextTimeSlot || "TBD"}.`,
                      notificationType: "BOOKING",
                      link: "/dashboard?tab=bookings",
                    });
                  }
                }
                await tx.booking.update({
                  where: { id },
                  data: {
                    autoOfferAttempt: nextAttempt,
                    autoOfferDispatchedAt: nowTx,
                    autoOfferStatus: "OFFERS_SENT",
                    statusHistory: nextHistory,
                  },
                });
              } else {
                await tx.booking.update({
                  where: { id },
                  data: {
                    autoOfferStatus: "EXHAUSTED",
                    autoOfferScheduledAt: null,
                    statusHistory: nextHistory,
                  },
                });
                autoOfferOutboxEvents.push({
                  idempotencyKey: `auto_offer:exhausted:${id}:attempt:${booking.autoOfferAttempt ?? 0}`,
                  eventType: "PROVIDER_ASSIGNMENT_REQUIRED",
                  recipientId: booking.providerId,
                  title: `Manual Assignment Required — ${booking.bookingNumber}`,
                  body: `All staff declined or no eligible staff remain for ${booking.service.title}. Please assign manually.`,
                  notificationType: "BOOKING",
                  link: "/dashboard?tab=bookings",
                });
              }
            }
            txBooking = await tx.booking.findUniqueOrThrow({ where: { id } });
          }
        } else if (staffAction && isEligibleOfferStaff) {
          const offerLock = `offer:${id}`;
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${offerLock}))`;
          if (staffAction === "ACCEPT") {
            const guard = await tx.booking.updateMany({
              where: {
                id,
                providerId: myStaff!.providerId,
                staffId: null,
                staffAssignmentStatus: "OFFERED",
              },
              data: {
                staffId: myStaff!.id,
                capacityReservedStaffId: null,
                staffAssignmentStatus: "ACCEPTED",
                staffRejectionReason: null,
                statusHistory: nextHistory,
              },
            });
            if (guard.count === 0) {
              throw new AuthApiException(
                "This job offer or assignment is no longer available.",
                409
              );
            }
            txBooking = await tx.booking.findUniqueOrThrow({ where: { id } });
          } else {
            txBooking = await tx.booking.update({
              where: { id },
              data: {
                staffRejectionReason:
                  parsed.data.staffRejectionReason?.trim() ||
                  "Declined by staff",
                statusHistory: nextHistory,
              },
            });
          }
        } else if (staffAction && isAssignedStaff) {
          const guard = await tx.booking.updateMany({
            where: {
              id,
              staffId: myStaff!.id,
              ...(staffAction === "ACCEPT"
                ? { staffAssignmentStatus: { in: ["PENDING", "NONE"] } }
                : {}),
            },
            data: {
              ...(staffAction === "ACCEPT"
                ? {
                    staffAssignmentStatus: "ACCEPTED",
                    staffRejectionReason: null,
                    capacityReservedStaffId: null,
                  }
                : {
                    staffId: null,
                    capacityReservedStaffId:
                      booking.capacityReservedStaffId ?? myStaff!.id,
                    staffAssignmentStatus: "REJECTED",
                    staffRejectionReason:
                      parsed.data.staffRejectionReason?.trim() ||
                      "Declined by staff",
                  }),
              statusHistory: nextHistory,
            },
          });
          if (guard.count === 0) {
            throw new AuthApiException(
              "This job offer or assignment is no longer available.",
              409
            );
          }
          txBooking = await tx.booking.findUniqueOrThrow({ where: { id } });
        } else if (isConfirming) {
          const confirmGuard = await tx.booking.updateMany({
            where: {
              id,
              status: {
                notIn: ["CANCELLED", "EXPIRED", "COMPLETED", "CONFIRMED"],
              },
            },
            data: {
              status: "CONFIRMED",
              confirmedAt: booking.confirmedAt ?? new Date(),
              confirmedById: booking.confirmedById ?? user.id,
              confirmationMethod:
                confirmationMethod ?? booking.confirmationMethod ?? null,
              ...(booking.staffId === null &&
              booking.provider.staffAssignmentMode === "AUTOMATIC"
                ? {
                    autoOfferStatus: "SCHEDULED",
                    autoOfferScheduledAt: new Date(
                      Date.now() +
                        Math.max(
                          0,
                          booking.provider.initialOfferDelayMinutes ?? 5
                        ) *
                          60_000
                    ),
                  }
                : {}),
              startDate: nextStartDate,
              endDate: nextEndDate,
              timeSlot: nextTimeSlot,
              ...(rescheduleReservedStaffId !== undefined
                ? { capacityReservedStaffId: rescheduleReservedStaffId }
                : {}),
              statusHistory: nextHistory,
            },
          });
          if (confirmGuard.count === 0) {
            const latest = await tx.booking.findUniqueOrThrow({
              where: { id },
            });
            if (latest.status === "CONFIRMED") {
              txBooking = latest;
            } else {
              throw new AuthApiException(
                "Cannot confirm a booking that is already cancelled, expired, or completed.",
                409
              );
            }
          } else {
            txBooking = await tx.booking.findUniqueOrThrow({ where: { id } });
          }
        } else {
          const shouldWithdrawOffers =
            nextStatus === "CANCELLED" ||
            nextStatus === "EXPIRED" ||
            cancelAutoOffers ||
            Boolean(isStaffAssign && validatedStaff) ||
            isReschedule;

          if (shouldWithdrawOffers) {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auto_offer:${id}`}))`;
            const pendingToWithdraw = await tx.staffBookingOffer.findMany({
              where: { bookingId: id, status: "PENDING" },
              include: { staffMember: { select: { userId: true } } },
            });
            if (pendingToWithdraw.length > 0) {
              await tx.staffBookingOffer.updateMany({
                where: { id: { in: pendingToWithdraw.map((o) => o.id) } },
                data: { status: "WITHDRAWN", respondedAt: nowTx },
              });
              for (const wo of pendingToWithdraw) {
                if (wo.staffMember.userId) {
                  autoOfferOutboxEvents.push({
                    idempotencyKey: `staff_offer:withdrawn:${wo.id}`,
                    eventType: "STAFF_BOOKING_OFFER_WITHDRAWN",
                    recipientId: wo.staffMember.userId,
                    title: `Offer Withdrawn — ${booking.bookingNumber}`,
                    body: `Automatic offer for ${booking.bookingNumber} (${booking.service.title}) was withdrawn.`,
                    notificationType: "BOOKING",
                    link: "/dashboard?tab=bookings",
                  });
                }
              }
            }
          }

          const rescheduleAutoFields =
            isReschedule &&
            booking.provider.staffAssignmentMode === "AUTOMATIC" &&
            ["CONFIRMED", "PAID"].includes(nextStatus) &&
            !validatedStaff &&
            !booking.staffId
              ? {
                  autoOfferStatus: "SCHEDULED",
                  autoOfferScheduledAt: new Date(
                    Date.now() +
                      Math.max(
                        0,
                        booking.provider.initialOfferDelayMinutes ?? 5
                      ) *
                        60_000
                  ),
                }
              : isReschedule
                ? { autoOfferStatus: null, autoOfferScheduledAt: null }
                : {};

          txBooking = await tx.booking.update({
            where: { id },
            data: {
              status: nextStatus,
              startDate: nextStartDate,
              endDate: nextEndDate,
              timeSlot: nextTimeSlot,
              cancellationReason:
                parsed.data.cancellationReason ?? booking.cancellationReason,
              ...(parsed.data.serviceAddress !== undefined
                ? { serviceAddress: parsed.data.serviceAddress.trim() || null }
                : {}),
              ...(parsed.data.servicePinCode !== undefined
                ? { servicePinCode: parsed.data.servicePinCode.trim() || null }
                : {}),
              ...(nextStatus === "CANCELLED" || nextStatus === "EXPIRED"
                ? {
                    capacityReservedStaffId: null,
                    autoOfferStatus: "CANCELLED",
                    autoOfferScheduledAt: null,
                  }
                : cancelAutoOffers
                  ? {
                      autoOfferStatus: "CANCELLED",
                      autoOfferScheduledAt: null,
                    }
                  : staffOfferAction
                    ? {
                        staffId: null,
                        capacityReservedStaffId:
                          booking.capacityReservedStaffId ??
                          booking.staffId ??
                          null,
                        staffAssignmentStatus:
                          staffOfferAction === "OFFER" ? "OFFERED" : "NONE",
                        staffRejectionReason: null,
                      }
                    : isStaffAssign
                      ? {
                          staffId: validatedStaff ? validatedStaff.id : null,
                          capacityReservedStaffId: validatedStaff
                            ? null
                            : (booking.capacityReservedStaffId ??
                              booking.staffId ??
                              null),
                          ...(validatedStaff
                            ? {
                                autoOfferStatus: "ACCEPTED",
                                autoOfferScheduledAt: null,
                              }
                            : {}),
                          staffAssignmentStatus: validatedStaff
                            ? "PENDING"
                            : "NONE",
                          staffRejectionReason: null,
                        }
                      : rescheduleReservedStaffId !== undefined
                        ? {
                            capacityReservedStaffId: rescheduleReservedStaffId,
                            ...rescheduleAutoFields,
                          }
                        : rescheduleAutoFields),
              statusHistory: nextHistory,
            },
          });
        }

        if (nextStatus === "PAID" || nextStatus === "COMPLETED") {
          const gross = Number(booking.totalPrice);
          const fee = Number(booking.platformFee);
          const net = Number(booking.providerEarnings);
          const rate = gross > 0 ? Number(((fee / gross) * 100).toFixed(2)) : 10;

          await tx.commission.upsert({
            where: { bookingId: booking.id },
            create: {
              bookingId: booking.id,
              providerId: booking.providerId,
              currency: booking.currency || "INR",
              grossAmount: gross,
              rate,
              feeAmount: fee,
              netAmount: net,
              status: "UNPAID",
            },
            update: {},
          });
        }

        const outboxEvents: OutboxEventInput[] = [...autoOfferOutboxEvents];
        if (staffOfferAction === "OFFER") {
          const activeTeam = await tx.staffMember.findMany({
            where: {
              providerId: booking.providerId,
              isActive: true,
              userId: { not: null },
            },
            select: { userId: true },
          });
          for (const m of activeTeam) {
            outboxEvents.push({
              idempotencyKey: `booking:${booking.id}:offer:${m.userId}:${eventTs}`,
              eventType: "JOB_OFFERED",
              recipientId: m.userId!,
              title: `Available Job Offer: ${booking.bookingNumber}`,
              body: `${booking.service.title} on ${nextStartDate.toDateString()} at ${nextTimeSlot || "TBD"} is open to claim.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });
          }
        } else if (staffAction && !isAutoOfferedStaff) {
          outboxEvents.push({
            idempotencyKey: `booking:${booking.id}:staffAction:${staffAction}:${user.id}:${eventTs}`,
            eventType:
              staffAction === "ACCEPT" ? "STAFF_ACCEPTED" : "STAFF_REJECTED",
            recipientId: booking.providerId,
            title:
              staffAction === "ACCEPT"
                ? `Staff Accepted Booking ${booking.bookingNumber}`
                : `Staff Declined Booking ${booking.bookingNumber}`,
            body:
              staffAction === "ACCEPT"
                ? `${myStaff?.name || "Staff"} accepted ${booking.service.title}.`
                : `${myStaff?.name || "Staff"} declined ${booking.service.title}${parsed.data.staffRejectionReason ? `: ${parsed.data.staffRejectionReason}` : ""}.`,
            notificationType: "BOOKING",
            link: "/dashboard?tab=bookings",
          });
          if (staffAction === "ACCEPT") {
            outboxEvents.push({
              idempotencyKey: `booking:${booking.id}:staffConfirmedCustomer:${eventTs}`,
              eventType: "STAFF_CONFIRMED_CUSTOMER",
              recipientId: booking.customerId,
              title: `Staff Confirmed for ${booking.bookingNumber}`,
              body: `${myStaff?.name || "A technician"} has confirmed your ${booking.service.title} appointment.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });
          }
        } else if (isStaffAssign && validatedStaff) {
          if (validatedStaff.userId) {
            outboxEvents.push({
              idempotencyKey: `booking:${booking.id}:assign:${validatedStaff.id}:${eventTs}`,
              eventType: "STAFF_ASSIGNED",
              recipientId: validatedStaff.userId,
              title: `New Job Assignment: ${booking.bookingNumber}`,
              body: `You were assigned to ${booking.service.title} on ${nextStartDate.toDateString()} at ${nextTimeSlot || "TBD"}.`,
              notificationType: "BOOKING",
              link: "/dashboard?tab=bookings",
            });
          }
          outboxEvents.push({
            idempotencyKey: `booking:${booking.id}:assignCustomer:${validatedStaff.id}:${eventTs}`,
            eventType: "STAFF_ASSIGNED_CUSTOMER",
            recipientId: booking.customerId,
            title: `Staff Assigned to ${booking.bookingNumber}`,
            body: `${validatedStaff.name} has been assigned to your ${booking.service.title} booking.`,
            notificationType: "BOOKING",
            link: "/dashboard?tab=bookings",
          });
        } else {
          const notifyUserId = isCustomer
            ? booking.providerId
            : booking.customerId;
          outboxEvents.push({
            idempotencyKey: isConfirming
              ? `booking:${booking.id}:confirmed`
              : `booking:${booking.id}:status:${nextStatus}:${notifyUserId}:${eventTs}`,
            eventType: isReschedule
              ? "BOOKING_RESCHEDULED"
              : isConfirming
                ? "BOOKING_CONFIRMED"
                : `BOOKING_${nextStatus}`,
            recipientId: notifyUserId,
            title: isConfirming
              ? `Appointment Confirmed — ${booking.bookingNumber}`
              : `Booking ${nextStatus.replaceAll("_", " ")}`,
            body: isConfirming
              ? `Your ${booking.service.title} appointment on ${nextStartDate.toDateString()} at ${nextTimeSlot || "TBD"} has been confirmed by the provider.`
              : `Booking ${booking.bookingNumber} (${booking.service.title}) is now ${nextStatus}.`,
            notificationType: "BOOKING",
            link: "/dashboard?tab=bookings",
          });
        }

        await enqueueOutboxEvents(tx, outboxEvents);
        return {
          updated: txBooking,
          outboxKeys: outboxEvents.map((e) => e.idempotencyKey),
        };
      }
    );

    await dispatchOutboxBestEffort(this.prisma, outboxKeys);

    if (
      !staffOfferAction &&
      !staffAction &&
      !(isStaffAssign && validatedStaff)
    ) {
      const env = loadApiEnv();
      void this.mailService
        .sendEmail({
          to: booking.customer.email,
          subject: `Booking Update (${nextStatus}) — ${booking.bookingNumber}`,
          title: "Booking Status Updated",
          bodyHtml: `<p>Hi ${booking.customer.name}, your booking <strong>${booking.bookingNumber}</strong> (${booking.service.title}) is now <strong>${nextStatus.replaceAll("_", " ")}</strong>.</p>`,
          cta: {
            label: "View Booking",
            url: `${env.appUrl}/dashboard?tab=bookings`,
          },
        })
        .catch(() => {});
    }

    return { booking: sanitizeBookingForResponse(updated, user.role) };
  }
}
