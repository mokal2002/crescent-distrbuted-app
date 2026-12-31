import "reflect-metadata";
import cookieParser from "cookie-parser";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PRISMA_CLIENT } from "../src/auth/auth.service";
import { setTestRoutingResolver } from "../src/common/routing";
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

const LOC_A = { lat: 19.076, lon: 72.8777 };
const LOC_B = { lat: 19.1136, lon: 72.8697 }; // Nearby
const LOC_C = { lat: 19.2183, lon: 72.9781 }; // Distant

describeIfDb("Step 7: Onsite Travel Buffer & Distance-Based Staff Scheduling (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let catId: string;
  let custCookie1: string;
  let custCookie2: string;

  let provAId: string;
  let provACookie: string;
  let provBCookie: string;

  let onsiteSvc1Id: string; // 60 min
  let onsiteSvc2Id: string; // 60 min (different service, same provider)
  let remoteSvcId: string; // 30 min

  let regStaffId: string;
  let regStaffCookie: string;
  let freeStaffId: string;
  let freeStaffCookie: string;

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
    const pass = "Step7TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: { name: `Step7 Cat ${ts}`, slug: `step7-cat-${ts}`, isActive: true },
    });
    catId = cat.id;

    const c1 = await prisma.user.create({
      data: {
        email: `s7-c1-${ts}@test.local`,
        passwordHash,
        name: "Step7 Cust 1",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    const c2 = await prisma.user.create({
      data: {
        email: `s7-c2-${ts}@test.local`,
        passwordHash,
        name: "Step7 Cust 2",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    custCookie1 = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: c1.email, password: pass })
    );
    custCookie2 = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: c2.email, password: pass })
    );

    const provA = await prisma.user.create({
      data: {
        email: `s7-prova-${ts}@test.local`,
        passwordHash,
        name: "Step7 Provider A",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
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
        email: `s7-provb-${ts}@test.local`,
        passwordHash,
        name: "Step7 Provider B",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    provBCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: provB.email, password: pass })
    );

    const svc1 = await prisma.service.create({
      data: {
        title: `Step7 Onsite 1 ${ts}`,
        slug: `step7-onsite-1-${ts}`,
        description: "Onsite repair 1",
        price: 500,
        durationMinutes: 60,
        deliveryType: "ONSITE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: catId,
        inheritProviderPinCodes: true,
      },
    });
    onsiteSvc1Id = svc1.id;

    const svc2 = await prisma.service.create({
      data: {
        title: `Step7 Onsite 2 ${ts}`,
        slug: `step7-onsite-2-${ts}`,
        description: "Onsite repair 2",
        price: 600,
        durationMinutes: 60,
        deliveryType: "ONSITE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: catId,
        inheritProviderPinCodes: true,
      },
    });
    onsiteSvc2Id = svc2.id;

    const rem = await prisma.service.create({
      data: {
        title: `Step7 Remote ${ts}`,
        slug: `step7-remote-${ts}`,
        description: "Remote support 30m",
        price: 300,
        durationMinutes: 30,
        deliveryType: "REMOTE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: catId,
      },
    });
    remoteSvcId = rem.id;

    const uReg = await prisma.user.create({
      data: {
        email: `s7-reg-${ts}@test.local`,
        passwordHash,
        name: "Step7 Reg Staff",
        role: "STAFF",
        isActive: true,
      },
    });
    const uFree = await prisma.user.create({
      data: {
        email: `s7-free-${ts}@test.local`,
        passwordHash,
        name: "Step7 Free Staff",
        role: "STAFF",
        isActive: true,
      },
    });

    const stReg = await prisma.staffMember.create({
      data: {
        name: "Step7 Regular",
        staffType: "REGULAR",
        providerId: provAId,
        userId: uReg.id,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    regStaffId = stReg.id;
    regStaffCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: uReg.email, password: pass })
    );

    const stFree = await prisma.staffMember.create({
      data: {
        name: "Step7 Freelancer",
        staffType: "FREELANCER",
        providerId: provAId,
        userId: uFree.id,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    freeStaffId = stFree.id;
    freeStaffCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: uFree.email, password: pass })
    );
  });

  afterEach(() => {
    setTestRoutingResolver(null);
  });

  afterAll(async () => {
    setTestRoutingResolver(null);
    await prisma.$disconnect();
    await app.close();
  });

  it("1-2, 9-14, 16, 22: FIXED mode blocks insufficient travel (both prev & next), cross-service & freelancer itineraries, independent staff capacity, manual assignment validation, provider isolation", async () => {
    // Configure Provider A FIXED 45-min travel buffer
    await request(app.getHttpServer())
      .put("/api/v1/provider/travel-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        travelCalculationMode: "FIXED",
        fixedTravelBufferMinutes: 45,
        travelSafetyMarginMinutes: 15,
        travelFallbackBufferMinutes: 60,
      })
      .expect(200);

    // Provider B cannot read/affect Provider A's settings (each provider only accesses own settings)
    const bSettings = await request(app.getHttpServer())
      .get("/api/v1/provider/travel-settings")
      .set("Cookie", provBCookie)
      .expect(200);
    expect(bSettings.body.settings.fixedTravelBufferMinutes).toBe(30);

    // Customer cannot access travel-settings
    await request(app.getHttpServer())
      .put("/api/v1/provider/travel-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie1)
      .send({
        travelCalculationMode: "FIXED",
        fixedTravelBufferMinutes: 10,
        travelSafetyMarginMinutes: 0,
        travelFallbackBufferMinutes: 10,
      })
      .expect(403);

    const date = futureDateStr(10);

    // Book regStaffId on onsiteSvc1 at 09:00 AM - 10:00 AM
    const b0900 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "09:00 AM",
          serviceAddress: "Loc A",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b0900.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaffId })
      .expect(200);

    // At 10:30 AM (only 30 min gap < 45 min fixed buffer):
    // regStaffId is blocked by travel, freeStaffId is available -> capacity = 1 (not 2!)
    const avail = await request(app.getHttpServer())
      .get(`/api/v1/services/${onsiteSvc2Id}/availability?date=${date}`)
      .expect(200);
    const slot1030 = avail.body.slots.find((s: any) => s.timeSlot === "10:30 AM");
    expect(slot1030.available).toBe(true);
    expect(slot1030.availableCapacity).toBe(1);

    // Unassigned booking at 10:30 AM reserves freeStaffId (freelancer) -> succeeds!
    const bFree = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc2Id,
          startDate: date,
          timeSlot: "10:30 AM",
          serviceAddress: "Loc B",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;

    // Manual assignment of regStaffId to bFree -> 409 (insufficient travel time)!
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bFree.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaffId })
      .expect(409);

    // Manual assignment of freeStaffId to bFree -> 200!
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bFree.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(200);

    // Freelancer follows identical travel rules: freeStaffId (10:30-11:30) blocked at 12:00 PM (30m < 45m)
    const b1200 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie2)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "12:00 PM",
          serviceAddress: "Loc C",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b1200.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(409);

    // Book freeStaffId at 03:30 PM - 04:30 PM, then try assigning freeStaffId at 02:00 PM - 03:00 PM (30m gap < 45m) -> 409!
    const b1530 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie2)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "03:30 PM",
          serviceAddress: "Loc C",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b1530.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(200);

    const b1400 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie2)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "02:00 PM",
          serviceAddress: "Loc A",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b1400.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(409);
  });

  it("3-8: DISTANCE_BASED road-route ETA + safety margin, routing failure & missing-coords fallback, and REMOTE appointments occupying continuous travel window", async () => {
    await request(app.getHttpServer())
      .put("/api/v1/provider/travel-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        travelCalculationMode: "DISTANCE_BASED",
        fixedTravelBufferMinutes: 30,
        travelSafetyMarginMinutes: 15,
        travelFallbackBufferMinutes: 60,
      })
      .expect(200);

    // Deterministic road ETA: A->B = 10 min (+ 15m margin = 25m); A->C = 45 min (+ 15m margin = 60m)
    setTestRoutingResolver(async (from, to) => {
      if (
        Math.abs(from.lat - LOC_A.lat) < 0.001 &&
        Math.abs(to.lat - LOC_B.lat) < 0.001
      ) {
        return 10;
      }
      if (
        Math.abs(from.lat - LOC_A.lat) < 0.001 &&
        Math.abs(to.lat - LOC_C.lat) < 0.001
      ) {
        return 45;
      }
      return 20;
    });

    const date = futureDateStr(12);

    // Book regStaffId at 09:00 AM - 10:00 AM at LOC_A
    const d0900a = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "09:00 AM",
          serviceAddress: "Loc A",
          servicePinCode: "400001",
          serviceLatitude: LOC_A.lat,
          serviceLongitude: LOC_A.lon,
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${d0900a.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaffId })
      .expect(200);

    // 10:30 AM at LOC_B needs 10 + 15 = 25 min <= 30 min gap -> 200 on assignment!
    const d1030reg = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "10:30 AM",
          serviceAddress: "Loc B",
          servicePinCode: "400001",
          serviceLatitude: LOC_B.lat,
          serviceLongitude: LOC_B.lon,
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${d1030reg.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaffId })
      .expect(200);

    // Book freeStaffId at 09:00 AM - 10:00 AM at LOC_A
    const d0900b = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "09:00 AM",
          serviceAddress: "Loc A",
          servicePinCode: "400001",
          serviceLatitude: LOC_A.lat,
          serviceLongitude: LOC_A.lon,
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${d0900b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(200);

    // 10:30 AM at LOC_C needs 45 + 15 = 60 min > 30 min gap (and regStaffId is already booked at 10:30 AM) -> 409!
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie2)
      .send({
        serviceId: onsiteSvc1Id,
        startDate: date,
        timeSlot: "10:30 AM",
        serviceAddress: "Loc C",
        servicePinCode: "400001",
        serviceLatitude: LOC_C.lat,
        serviceLongitude: LOC_C.lon,
      })
      .expect(409);

    // 6: Missing coordinates uses 60m fallback -> 10:30 AM (30m gap) blocked with 409!
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie2)
      .send({
        serviceId: onsiteSvc1Id,
        startDate: date,
        timeSlot: "10:30 AM",
        serviceAddress: "No Coords Address",
        servicePinCode: "400001",
      })
      .expect(409);

    // 5: Routing failure uses 60m fallback -> 10:30 AM at LOC_B blocked with 409!
    setTestRoutingResolver(async () => {
      throw new Error("Routing service down");
    });
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie2)
      .send({
        serviceId: onsiteSvc1Id,
        startDate: date,
        timeSlot: "10:30 AM",
        serviceAddress: "Loc B",
        servicePinCode: "400001",
        serviceLatitude: LOC_B.lat,
        serviceLongitude: LOC_B.lon,
      })
      .expect(409);

    // 7-8: REMOTE booking at 10:00 AM - 10:30 AM for freeStaffId does NOT need travel (200 on assign),
    // AND occupies 10:00-10:30 so an ONSITE booking at 11:00 AM at LOC_C (needs 60m continuous) is blocked (409)!
    setTestRoutingResolver(async () => 45); // 45 + 15 = 60m required
    const rem1000 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie2)
        .send({
          serviceId: remoteSvcId,
          startDate: date,
          timeSlot: "10:00 AM",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${rem1000.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freeStaffId })
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie2)
      .send({
        serviceId: onsiteSvc1Id,
        startDate: date,
        timeSlot: "11:00 AM",
        serviceAddress: "Loc C",
        servicePinCode: "400001",
        serviceLatitude: LOC_C.lat,
        serviceLongitude: LOC_C.lon,
      })
      .expect(409);
  });

  it("15, 17-21: concurrent booking race respects travel, automatic offers filter by travel, first-acceptance-wins, cancel & reschedule recalculate travel", async () => {
    await request(app.getHttpServer())
      .put("/api/v1/provider/travel-settings")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        travelCalculationMode: "FIXED",
        fixedTravelBufferMinutes: 45,
        travelSafetyMarginMinutes: 15,
        travelFallbackBufferMinutes: 60,
      })
      .expect(200);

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

    const date = futureDateStr(15);

    // Book regStaffId at 09:00 AM (blocks regStaffId at 10:30 AM due to 45m fixed buffer)
    const r0900 = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "09:00 AM",
          serviceAddress: "Loc A",
          servicePinCode: "400001",
        })
        .expect(201)
    ).body.booking;
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${r0900.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regStaffId })
      .expect(200);

    // 15, 21: Simultaneous unassigned bookings at 10:30 AM -> only 1 succeeds (freeStaffId), other gets 409!
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie1)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "10:30 AM",
          serviceAddress: "Loc B",
          servicePinCode: "400001",
        }),
      request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", custCookie2)
        .send({
          serviceId: onsiteSvc1Id,
          startDate: date,
          timeSlot: "10:30 AM",
          serviceAddress: "Loc C",
          servicePinCode: "400001",
        }),
    ]);
    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const winner = r1.status === 201 ? r1.body.booking : r2.body.booking;
    const winnerCookie = r1.status === 201 ? custCookie1 : custCookie2;

    // 17: Confirm winner -> worker only sends automatic offer to freeStaffId (NOT regStaffId!)
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${winner.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));

    const offers = await prisma.staffBookingOffer.findMany({
      where: { bookingId: winner.id },
    });
    expect(offers.map((o) => o.staffMemberId)).toEqual([freeStaffId]);

    // 18: freeStaffId accepts atomically
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${winner.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freeStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(200);

    // 20: Reschedule winner to 12:00 PM (valid) -> 200
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${winner.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", winnerCookie)
      .send({ startDate: date, timeSlot: "12:00 PM" })
      .expect(200);

    // 19: Cancel winner -> releases capacity so 10:30 AM becomes available again (capacity = 1 for freeStaffId)
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${winner.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", winnerCookie)
      .send({ status: "CANCELLED", cancellationReason: "Done" })
      .expect(200);

    const availAfterCancel = await request(app.getHttpServer())
      .get(`/api/v1/services/${onsiteSvc1Id}/availability?date=${date}`)
      .expect(200);
    expect(
      availAfterCancel.body.slots.find((s: any) => s.timeSlot === "10:30 AM")
        .availableCapacity
    ).toBe(1);
  });
});
