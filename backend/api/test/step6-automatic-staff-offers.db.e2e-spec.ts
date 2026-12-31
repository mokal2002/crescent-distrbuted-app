import "reflect-metadata";
import cookieParser from "cookie-parser";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PRISMA_CLIENT } from "../src/auth/auth.service";
import { processAutoStaffOffersBatch } from "../../worker/src/staff-offers-worker";

const TEST_DB_URL = process.env.AUTH_TEST_DATABASE_URL;
const describeIfDb = TEST_DB_URL ? describe : describe.skip;
const ORIGIN = "http://localhost:3000";

function extractCookie(res: request.Response): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((c) => c.startsWith("crescent_session="));
  return found ? found.split(";")[0] : "";
}

function futureDateStr(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().split("T")[0];
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function buildAllDaysWorkingHours(start = "08:00", end = "20:00") {
  const wh: Record<string, { enabled: boolean; start: string; end: string }> = {};
  for (const k of WEEKDAY_KEYS) {
    wh[k] = { enabled: true, start, end };
  }
  return wh;
}

describeIfDb("Step 6: Automatic Staff Assignment Offers (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let catId: string;
  let reqSkillId: string;

  let customerCookie: string;
  let customerCookie2: string;

  // Provider A (AUTOMATIC mode)
  let provAId: string;
  let provACookie: string;
  let serviceAId: string;

  // Provider A staff:
  let regStaff1Id: string;
  let regStaff1Cookie: string;
  let regStaff2Id: string;
  let regStaff2Cookie: string;
  let freeStaff1Id: string;
  let freeStaff1Cookie: string;
  let noSkillStaffId: string;
  let inactiveStaffId: string;
  let leaveStaffId: string;
  let busyStaffId: string;

  const leaveDate = futureDateStr(15);
  const busyDate = futureDateStr(16);

  // Provider B (MANUAL mode)
  let provBId: string;
  let provBCookie: string;
  let serviceBId: string;
  let staffBId: string;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });
    await prisma.$connect();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PRISMA_CLIENT)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    await app.init();

    const ts = Date.now();
    const pass = "Step6TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: { name: `Step6 Cat ${ts}`, slug: `step6-cat-${ts}`, isActive: true },
    });
    catId = cat.id;

    const sk = await prisma.skill.create({
      data: { name: `Step6 Skill ${ts}`, slug: `step6-skill-${ts}` },
    });
    reqSkillId = sk.id;

    const cust = await prisma.user.create({
      data: {
        email: `s6-cust-${ts}@test.local`,
        passwordHash,
        name: "Step6 Customer",
        phone: "+919800000001",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    const cust2 = await prisma.user.create({
      data: {
        email: `s6-cust2-${ts}@test.local`,
        passwordHash,
        name: "Step6 Customer 2",
        phone: "+919800000002",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    customerCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: cust.email, password: pass })
    );
    customerCookie2 = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: cust2.email, password: pass })
    );

    const provA = await prisma.user.create({
      data: {
        email: `s6-prova-${ts}@test.local`,
        passwordHash,
        name: "Step6 Provider A",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    provAId = provA.id;
    provACookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: provA.email, password: pass })
    );

    const provB = await prisma.user.create({
      data: {
        email: `s6-provb-${ts}@test.local`,
        passwordHash,
        name: "Step6 Provider B",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    provBId = provB.id;
    provBCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: provB.email, password: pass })
    );

    const svcA = await prisma.service.create({
      data: {
        title: `Step6 Auto Service ${ts}`,
        slug: `step6-auto-${ts}`,
        description: "Remote IT support",
        price: 500,
        durationMinutes: 60,
        deliveryType: "REMOTE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: catId,
        requiredSkills: { create: [{ skillId: reqSkillId }] },
      },
    });
    serviceAId = svcA.id;

    const svcB = await prisma.service.create({
      data: {
        title: `Step6 Manual Service ${ts}`,
        slug: `step6-manual-${ts}`,
        description: "Manual assignment service",
        price: 400,
        durationMinutes: 60,
        deliveryType: "REMOTE",
        status: "PUBLISHED",
        providerId: provBId,
        categoryId: catId,
      },
    });
    serviceBId = svcB.id;

    const makeStaff = async (
      idx: string,
      opts: {
        staffType?: "REGULAR" | "FREELANCER";
        isActive?: boolean;
        hasSkill?: boolean;
        leaveDates?: string[];
      }
    ) => {
      const u = await prisma.user.create({
        data: {
          email: `s6-st-${idx}-${ts}@test.local`,
          passwordHash,
          name: `Step6 Staff ${idx}`,
          role: "STAFF",
          isActive: true,
        },
      });
      const st = await prisma.staffMember.create({
        data: {
          name: `Step6 Staff ${idx}`,
          staffType: opts.staffType ?? "REGULAR",
          providerId: provAId,
          userId: u.id,
          isActive: opts.isActive ?? true,
          leaveDates: opts.leaveDates ?? [],
          workingHours: buildAllDaysWorkingHours(),
          ...(opts.hasSkill !== false
            ? { approvedSkills: { create: [{ skillId: reqSkillId }] } }
            : {}),
        },
      });
      const cookie = extractCookie(
        await request(app.getHttpServer())
          .post("/api/v1/auth/login")
          .set("Origin", ORIGIN)
          .send({ email: u.email, password: pass })
      );
      return { id: st.id, cookie };
    };

    const r1 = await makeStaff("reg1", { staffType: "REGULAR" });
    regStaff1Id = r1.id;
    regStaff1Cookie = r1.cookie;

    const r2 = await makeStaff("reg2", { staffType: "REGULAR" });
    regStaff2Id = r2.id;
    regStaff2Cookie = r2.cookie;

    const f1 = await makeStaff("free1", { staffType: "FREELANCER" });
    freeStaff1Id = f1.id;
    freeStaff1Cookie = f1.cookie;

    noSkillStaffId = (await makeStaff("noskill", { hasSkill: false })).id;
    inactiveStaffId = (await makeStaff("inactive", { isActive: false })).id;
    leaveStaffId = (await makeStaff("leave", { leaveDates: [leaveDate] })).id;
    busyStaffId = (await makeStaff("busy", {})).id;

    // Staff for Provider B (MANUAL)
    const sb = await prisma.staffMember.create({
      data: {
        name: "Step6 Manual Staff B",
        providerId: provBId,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    staffBId = sb.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it("1-2: MANUAL mode unchanged; AUTOMATIC mode creates no offer before provider confirmation", async () => {
    // Configure Provider A to AUTOMATIC (delay 2 min, timeout 5 min)
    const putRes = await request(app.getHttpServer())
      .put("/api/v1/provider/assignment-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        staffAssignmentMode: "AUTOMATIC",
        initialOfferDelayMinutes: 2,
        staffOfferTimeoutMinutes: 5,
      })
      .expect(200);
    expect(putRes.body.settings.staffAssignmentMode).toBe("AUTOMATIC");

    // Provider B remains MANUAL by default
    const getB = await request(app.getHttpServer())
      .get("/api/v1/provider/assignment-settings")
      .set("Cookie", provBCookie)
      .expect(200);
    expect(getB.body.settings.staffAssignmentMode).toBe("MANUAL");

    // Book & confirm on Provider B (MANUAL) -> no auto offers scheduled
    const dateB = futureDateStr(8);
    const bMan = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({ serviceId: serviceBId, startDate: dateB, timeSlot: "09:00 AM" })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bMan.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provBCookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 10 * 60_000));
    expect(
      await prisma.staffBookingOffer.count({ where: { bookingId: bMan.id } })
    ).toBe(0);
    // Manual assign still works
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bMan.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provBCookie)
      .send({ staffId: staffBId })
      .expect(200);

    // Book on Provider A (AUTOMATIC) BEFORE confirmation -> no offer created
    const dateA = futureDateStr(9);
    const bAuto = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({ serviceId: serviceAId, startDate: dateA, timeSlot: "09:00 AM" })
        .expect(201)
    ).body.booking;
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 10 * 60_000));
    expect(
      await prisma.staffBookingOffer.count({ where: { bookingId: bAuto.id } })
    ).toBe(0);
  });

  it("3-10, 23-24: initial delay respected, all eligible REGULAR+FREELANCER receive simultaneous offers, ineligible excluded, duplicate/parallel workers idempotent", async () => {
    const date = leaveDate; // leaveStaffId is on leave on this date!
    const slot = "10:30 AM";

    // Give busyStaffId a conflicting booking on another date? Let's test busyStaffId on busyDate too, and here book busyStaffId at 10:30 AM on leaveDate
    const busyBooking = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({
          serviceId: serviceAId,
          startDate: date,
          timeSlot: slot,
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${busyBooking.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: busyStaffId })
      .expect(200);

    const b = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({
          serviceId: serviceAId,
          startDate: date,
          timeSlot: slot,
          issueDescription: "Slow WiFi & DNS dropouts",
        })
        .expect(201)
    ).body.booking;

    const confirmRes = await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "WHATSAPP" })
      .expect(200);
    expect(confirmRes.body.booking.autoOfferStatus).toBe("SCHEDULED");

    // 3: Before 2-min delay expires -> worker creates 0 offers
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 30_000));
    expect(
      await prisma.staffBookingOffer.count({ where: { bookingId: b.id } })
    ).toBe(0);

    // 23-24: After delay expires, run 2 parallel workers + a duplicate run -> exactly 1 offer per eligible staff!
    const afterDelay = new Date(Date.now() + 3 * 60_000);
    await Promise.all([
      processAutoStaffOffersBatch(prisma, afterDelay),
      processAutoStaffOffersBatch(prisma, afterDelay),
    ]);
    await processAutoStaffOffersBatch(prisma, afterDelay);

    const offers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b.id },
      orderBy: { staffMemberId: "asc" },
    });
    const offeredStaffIds = offers.map((o) => o.staffMemberId).sort();
    // Only regStaff1, regStaff2, freeStaff1 are eligible! (noSkill, inactive, leave, busy excluded)
    expect(offeredStaffIds).toEqual(
      [regStaff1Id, regStaff2Id, freeStaff1Id].sort()
    );
    expect(offeredStaffIds).not.toContain(noSkillStaffId);
    expect(offeredStaffIds).not.toContain(inactiveStaffId);
    expect(offeredStaffIds).not.toContain(leaveStaffId);
    expect(offeredStaffIds).not.toContain(busyStaffId);

    // Staff sees offer via GET /api/v1/staff/offers
    const staffOffersRes = await request(app.getHttpServer())
      .get("/api/v1/staff/offers")
      .set("Cookie", freeStaff1Cookie)
      .expect(200);
    expect(
      staffOffersRes.body.offers.some(
        (o: any) => o.bookingId === b.id && o.status === "PENDING"
      )
    ).toBe(true);
  });

  it("11-12, 25: first acceptance wins; two simultaneous acceptances produce exactly one assignment and withdraw others", async () => {
    const date = futureDateStr(18);
    const slot = "12:00 PM";

    // Set 0-minute delay for fast dispatch
    await request(app.getHttpServer())
      .put("/api/v1/provider/assignment-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        staffAssignmentMode: "AUTOMATIC",
        initialOfferDelayMinutes: 0,
        staffOfferTimeoutMinutes: 5,
      })
      .expect(200);

    const b = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({ serviceId: serviceAId, startDate: date, timeSlot: slot })
        .expect(201)
    ).body.booking;

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "IN_APP_CHAT" })
      .expect(200);

    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    // Simultaneous acceptance by regStaff1 and freeStaff1
    const [acc1, acc2] = await Promise.all([
      request(app.getHttpServer())
        .patch(`/api/v1/bookings/${b.id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", regStaff1Cookie)
        .send({ staffAction: "ACCEPT" }),
      request(app.getHttpServer())
        .patch(`/api/v1/bookings/${b.id}`)
        .set("Origin", ORIGIN)
        .set("Cookie", freeStaff1Cookie)
        .send({ staffAction: "ACCEPT" }),
    ]);

    expect([acc1.status, acc2.status].sort((a, b) => a - b)).toEqual([200, 409]);

    const finalBooking = await prisma.booking.findUnique({
      where: { id: b.id },
      select: { staffId: true, capacityReservedStaffId: true, autoOfferStatus: true },
    });
    expect(finalBooking?.staffId).toBeTruthy();
    expect(finalBooking?.capacityReservedStaffId).toBeNull();
    expect(finalBooking?.autoOfferStatus).toBe("ACCEPTED");

    const finalOffers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b.id },
    });
    expect(finalOffers.filter((o) => o.status === "ACCEPTED").length).toBe(1);
    expect(finalOffers.filter((o) => o.status === "WITHDRAWN").length).toBe(
      finalOffers.length - 1
    );
  });

  it("13-14, 17: rejection leaves other offers active, preserves capacity, and all-rejected notifies provider for manual assignment", async () => {
    const date = futureDateStr(19);
    const slot = "02:00 PM";

    const b = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({ serviceId: serviceAId, startDate: date, timeSlot: slot })
        .expect(201)
    ).body.booking;

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);

    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    // regStaff1 rejects -> other offers stay PENDING, capacityReservedStaffId preserved
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regStaff1Cookie)
      .send({ staffAction: "REJECT", staffRejectionReason: "Traffic" })
      .expect(200);

    const dbMid = await prisma.booking.findUnique({
      where: { id: b.id },
      select: { capacityReservedStaffId: true, status: true },
    });
    expect(dbMid?.capacityReservedStaffId).toBeTruthy();
    expect(dbMid?.status).toBe("CONFIRMED");

    // Remaining eligible staff also reject
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regStaff2Cookie)
      .send({ staffAction: "REJECT" })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freeStaff1Cookie)
      .send({ staffAction: "REJECT" })
      .expect(200);
    // busyStaffId is also eligible on date 19! Wait: busyStaffId was only busy on leaveDate!
    // Check if busyStaffId is PENDING or if all 4 were offered:
    // Simulate busyStaffId's offer expiring so worker handles expiration -> exhaustion
    const pendingLeft = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b.id, status: "PENDING" },
    });
    if (pendingLeft.length > 0) {
      await prisma.staffBookingOffer.updateMany({
        where: { id: { in: pendingLeft.map((p) => p.id) } },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await processAutoStaffOffersBatch(prisma, new Date());
    }

    const reqNotif = await prisma.notificationOutbox.findFirst({
      where: {
        recipientId: provAId,
        eventType: "PROVIDER_ASSIGNMENT_REQUIRED",
        metadata: { path: ["bookingId"], equals: b.id },
      },
    });
    expect(reqNotif).toBeTruthy();

    // 19: Provider can still manually assign after automatic offers fail
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaff1Id })
      .expect(200);
  });

  it("15-16, 18, 20-22: expiration after timeout, restart survival, manual assign withdraws offers, cancel & reschedule withdraw offers", async () => {
    const date = futureDateStr(20);
    const slot = "03:30 PM";

    const b1 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie2)
        .send({ serviceId: serviceAId, startDate: date, timeSlot: slot })
        .expect(201)
    ).body.booking;

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b1.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);

    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    // Simulate worker restart & timeout expiry (6 minutes later)
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 6 * 60_000));

    const expiredOffers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b1.id },
    });
    expect(expiredOffers.every((o) => o.status === "EXPIRED")).toBe(true);
    const exhaustedNotif = await prisma.notificationOutbox.findFirst({
      where: {
        recipientId: provAId,
        eventType: "PROVIDER_ASSIGNMENT_REQUIRED",
        metadata: { path: ["bookingId"], equals: b1.id },
      },
    });
    expect(exhaustedNotif).toBeTruthy();

    // 20: Manual assignment withdraws pending offers
    const b2 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie2)
        .send({ serviceId: serviceAId, startDate: date, timeSlot: "05:00 PM" })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b2.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b2.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaff2Id })
      .expect(200);
    const b2Offers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b2.id },
    });
    expect(b2Offers.every((o) => o.status === "WITHDRAWN")).toBe(true);

    // 22 & 21: Reschedule withdraws outdated offers & reschedules; Cancel withdraws pending offers & releases capacity
    const date3 = futureDateStr(21);
    const b3 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie2)
        .send({ serviceId: serviceAId, startDate: date3, timeSlot: "09:00 AM" })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b3.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b3.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie2)
      .send({ startDate: date3, timeSlot: "12:00 PM" })
      .expect(200);

    const b3AfterResched = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b3.id },
    });
    expect(b3AfterResched.every((o) => o.status === "WITHDRAWN")).toBe(true);

    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));
    const b3Attempt2 = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b3.id, attempt: 2 },
    });
    expect(b3Attempt2.length).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b3.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CANCELLED", cancellationReason: "No longer needed" })
      .expect(200);

    const b3FinalOffers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: b3.id },
    });
    expect(b3FinalOffers.every((o) => o.status === "WITHDRAWN")).toBe(true);

    const b3Db = await prisma.booking.findUnique({
      where: { id: b3.id },
      select: { capacityReservedStaffId: true, autoOfferStatus: true },
    });
    expect(b3Db?.capacityReservedStaffId).toBeNull();
    expect(b3Db?.autoOfferStatus).toBe("CANCELLED");
  });
});
