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

describeIfDb("Step 8: Complete Integrated Booking Workflow (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let custACookie: string;
  let custAId: string;
  let custBCookie: string;

  let provACookie: string;
  let provAId: string;
  let provBCookie: string;

  let regStaffId: string;
  let regStaffCookie: string;
  let freeStaffId: string;
  let freeStaffCookie: string;

  let remoteSvcId: string;
  let onsiteSvcId: string;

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
    const pass = "Step8TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: { name: `Step8 Cat ${ts}`, slug: `step8-cat-${ts}`, isActive: true },
    });
    const skill = await prisma.skill.create({
      data: { name: `Step8 Skill ${ts}`, slug: `step8-skill-${ts}` },
    });

    const custA = await prisma.user.create({
      data: {
        email: `s8-custa-${ts}@test.local`,
        passwordHash,
        name: "Step8 Customer A",
        phone: "+919876500001",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    custAId = custA.id;
    const custB = await prisma.user.create({
      data: {
        email: `s8-custb-${ts}@test.local`,
        passwordHash,
        name: "Step8 Customer B",
        phone: "+919876500002",
        role: "CUSTOMER",
        isActive: true,
      },
    });

    const provA = await prisma.user.create({
      data: {
        email: `s8-prova-${ts}@test.local`,
        passwordHash,
        name: "Step8 Provider A",
        businessName: "Crescent Integrated IT",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    provAId = provA.id;
    const provB = await prisma.user.create({
      data: {
        email: `s8-provb-${ts}@test.local`,
        passwordHash,
        name: "Step8 Provider B",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
        workingHours: buildAllDaysWorkingHours(),
      },
    });

    const uReg = await prisma.user.create({
      data: {
        email: `s8-reg-${ts}@test.local`,
        passwordHash,
        name: "Step8 Regular Staff",
        role: "STAFF",
        isActive: true,
      },
    });
    const uFree = await prisma.user.create({
      data: {
        email: `s8-free-${ts}@test.local`,
        passwordHash,
        name: "Step8 Freelancer Staff",
        role: "STAFF",
        isActive: true,
      },
    });

    const stReg = await prisma.staffMember.create({
      data: {
        name: "Step8 Regular",
        staffType: "REGULAR",
        providerId: provAId,
        userId: uReg.id,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
        approvedSkills: { create: [{ skillId: skill.id }] },
      },
    });
    regStaffId = stReg.id;

    const stFree = await prisma.staffMember.create({
      data: {
        name: "Step8 Freelancer",
        staffType: "FREELANCER",
        providerId: provAId,
        userId: uFree.id,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
        approvedSkills: { create: [{ skillId: skill.id }] },
      },
    });
    freeStaffId = stFree.id;

    remoteSvcId = (
      await prisma.service.create({
        data: {
          title: `Step8 Remote Help ${ts}`,
          slug: `step8-remote-${ts}`,
          description: "Remote IT troubleshooting",
          price: 499,
          durationMinutes: 60,
          deliveryType: "REMOTE",
          status: "PUBLISHED",
          providerId: provAId,
          categoryId: cat.id,
          requiredSkills: { create: [{ skillId: skill.id }] },
        },
      })
    ).id;

    onsiteSvcId = (
      await prisma.service.create({
        data: {
          title: `Step8 Onsite Repair ${ts}`,
          slug: `step8-onsite-${ts}`,
          description: "Onsite workstation repair",
          price: 899,
          durationMinutes: 60,
          deliveryType: "ONSITE",
          status: "PUBLISHED",
          providerId: provAId,
          categoryId: cat.id,
          inheritProviderPinCodes: true,
          requiredSkills: { create: [{ skillId: skill.id }] },
        },
      })
    ).id;

    custACookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: custA.email, password: pass })
    );
    custBCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: custB.email, password: pass })
    );
    provACookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: provA.email, password: pass })
    );
    provBCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: provB.email, password: pass })
    );
    regStaffCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: uReg.email, password: pass })
    );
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

  it("E2E 1: Complete REMOTE journey (discovery without location -> issue -> capacity -> chat -> confirm -> auto offers -> first accept -> deliver)", async () => {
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

    // Discover remote service without location
    const discRes = await request(app.getHttpServer())
      .get("/api/v1/services")
      .expect(200);
    expect(discRes.body.services.some((s: any) => s.id === remoteSvcId)).toBe(
      true
    );

    const date = futureDateStr(25);
    const slot = "09:00 AM";

    // Customer submits remote booking with issueDescription, no address/PIN
    const bookRes = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: remoteSvcId,
        startDate: date,
        timeSlot: slot,
        issueDescription: "Outlook keeps crashing with error 0x8004010F",
      })
      .expect(201);
    const bookingId = bookRes.body.booking.id as string;
    expect(bookRes.body.booking.deliveryType).toBe("REMOTE");
    expect(bookRes.body.booking.capacityReservedStaffId).toBeUndefined();

    // Provider initiates Crescent Chat and confirms via IN_APP_CHAT
    await request(app.getHttpServer())
      .post("/api/v1/messages")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        recipientId: custAId,
        serviceId: remoteSvcId,
        content: "Reviewing your Outlook crash now.",
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "IN_APP_CHAT" })
      .expect(200);

    // Duplicate confirmation is safe & idempotent
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "IN_APP_CHAT" })
      .expect(200);

    // Worker dispatches automatic offers to both REGULAR & FREELANCER staff
    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));
    const offers = await prisma.staffBookingOffer.findMany({
      where: { bookingId },
    });
    expect(offers.map((o) => o.staffMemberId).sort()).toEqual(
      [regStaffId, freeStaffId].sort()
    );

    // First acceptance wins (regStaff accepts, freeStaff gets 409)
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freeStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(409);

    // Mark PAID in DB (simulating verified payment) -> staff delivers IN_PROGRESS -> COMPLETED
    await prisma.booking.update({
      where: { id: bookingId },
      data: { paymentStatus: "PAID" },
    });
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regStaffCookie)
      .send({ status: "IN_PROGRESS" })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regStaffCookie)
      .send({ status: "COMPLETED" })
      .expect(200);
  });

  it("E2E 2-3: Complete ONSITE journey (saved address with GPS coords -> PIN filter -> travel-aware availability & auto offers -> security checks)", async () => {
    setTestRoutingResolver(async () => 20); // 20m road ETA + 15m margin = 35m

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

    // Customer A saves an address with confirmed GPS coordinates
    const addrRes = await request(app.getHttpServer())
      .post("/api/v1/addresses")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        label: "Office",
        houseNumber: "101",
        street: "MG Road",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400001",
        latitude: 19.076,
        longitude: 72.8777,
        isDefault: true,
      })
      .expect(201);
    const addrId = addrRes.body.address.id as string;

    // Customer B cannot modify Customer A's address
    await request(app.getHttpServer())
      .patch(`/api/v1/addresses/${addrId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", custBCookie)
      .send({ label: "Hijacked" })
      .expect(404);

    // PIN-filtered discovery finds onsiteSvcId for 400001, excludes for 560001
    const matchDisc = await request(app.getHttpServer())
      .get("/api/v1/services?pinCode=400001")
      .expect(200);
    expect(matchDisc.body.services.some((s: any) => s.id === onsiteSvcId)).toBe(
      true
    );

    const missDisc = await request(app.getHttpServer())
      .get("/api/v1/services?pinCode=560001")
      .expect(200);
    expect(missDisc.body.services.some((s: any) => s.id === onsiteSvcId)).toBe(
      false
    );

    const date = futureDateStr(26);

    // Customer cannot manipulate deliveryType on an ONSITE service
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: onsiteSvcId,
        startDate: date,
        timeSlot: "09:00 AM",
        deliveryType: "REMOTE",
        savedAddressId: addrId,
      })
      .expect(400);

    // Book onsite service using savedAddressId (persists coords internally, hides from API response)
    const bookRes = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: onsiteSvcId,
        startDate: date,
        timeSlot: "09:00 AM",
        savedAddressId: addrId,
        issueDescription: "Workstation SSD not detected in BIOS",
      })
      .expect(201);
    const onsiteBookingId = bookRes.body.booking.id as string;
    expect(bookRes.body.booking.serviceLatitude).toBeUndefined();
    expect(bookRes.body.booking.serviceLongitude).toBeUndefined();

    const dbRow = await prisma.booking.findUnique({
      where: { id: onsiteBookingId },
      select: { serviceLatitude: true, serviceLongitude: true },
    });
    expect(dbRow?.serviceLatitude).toBe(19.076);
    expect(dbRow?.serviceLongitude).toBe(72.8777);

    // Cross-customer & cross-provider isolation
    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${onsiteBookingId}`)
      .set("Cookie", custBCookie)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${onsiteBookingId}`)
      .set("Cookie", provBCookie)
      .expect(403);

    // Provider confirms via PHONE -> worker sends offers -> freelancer accepts
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${onsiteBookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);

    await processAutoStaffOffersBatch(prisma, new Date(Date.now() + 5_000));
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${onsiteBookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freeStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(200);
  });
});
