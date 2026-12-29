import "reflect-metadata";
import cookieParser from "cookie-parser";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PRISMA_CLIENT } from "../src/auth/auth.service";

const TEST_DB_URL = process.env.AUTH_TEST_DATABASE_URL;
const describeIfDb = TEST_DB_URL ? describe : describe.skip;
const ORIGIN = "http://localhost:3000";

function extractCookie(res: request.Response): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((c) => c.startsWith("crescent_session="));
  return found ? found.split(";")[0] : "";
}

function futureDateStr(daysAhead = 5): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().split("T")[0];
}

describeIfDb("Step 1: Service Delivery Types & Location-Based Discovery (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let catId: string;
  let catSlug: string;
  let verifiedProvId: string;
  let verifiedProvCookie: string;
  let noPinProvId: string;
  let noPinProvCookie: string;
  let otherProvCookie: string;
  let customerCookie: string;

  let remoteSvcId: string;
  let inheritedOnsiteSvcId: string;
  let specificOnsiteSvcId: string;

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
    const pass = "Step1TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: {
        name: `Step1 Tech ${ts}`,
        slug: `step1-tech-${ts}`,
        isActive: true,
      },
    });
    catId = cat.id;
    catSlug = cat.slug;

    const verifiedProv = await prisma.user.create({
      data: {
        email: `s1-prov1-${ts}@test.local`,
        passwordHash,
        name: "Step1 Verified Provider",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
      },
    });
    verifiedProvId = verifiedProv.id;

    const noPinProv = await prisma.user.create({
      data: {
        email: `s1-prov2-${ts}@test.local`,
        passwordHash,
        name: "Step1 No-PIN Provider",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: [],
      },
    });
    noPinProvId = noPinProv.id;

    const otherProv = await prisma.user.create({
      data: {
        email: `s1-prov3-${ts}@test.local`,
        passwordHash,
        name: "Step1 Other Provider",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["560001"],
      },
    });

    const customer = await prisma.user.create({
      data: {
        email: `s1-cust-${ts}@test.local`,
        passwordHash,
        name: "Step1 Customer",
        role: "CUSTOMER",
        isActive: true,
      },
    });

    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Step1 Unlimited ${ts}`,
        slug: `step1-unlimited-${ts}`,
        price: 999,
        durationDays: 30,
        maxServices: 20,
      },
    });
    await prisma.providerSubscription.createMany({
      data: [
        {
          providerId: verifiedProvId,
          planId: plan.id,
          status: "ACTIVE",
          startsAt: new Date(Date.now() - 86_400_000),
          endsAt: new Date(Date.now() + 29 * 86_400_000),
        },
        {
          providerId: noPinProvId,
          planId: plan.id,
          status: "ACTIVE",
          startsAt: new Date(Date.now() - 86_400_000),
          endsAt: new Date(Date.now() + 29 * 86_400_000),
        },
      ],
    });

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email, password: pass });
      expect(r.status).toBe(200);
      return extractCookie(r);
    };

    verifiedProvCookie = await login(verifiedProv.email);
    noPinProvCookie = await login(noPinProv.email);
    otherProvCookie = await login(otherProv.email);
    customerCookie = await login(customer.email);
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it("1-3: enforces REMOTE without PINs, ONSITE with valid PINs, and rejects ONSITE publishing without coverage", async () => {
    // 1. Remote service creation without PIN codes (provider has 400001, must NOT inherit)
    const remoteRes = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", verifiedProvCookie)
      .send({
        title: "Desktop Troubleshooting - Remote",
        description: "Remote screen-sharing troubleshooting and OS diagnostics.",
        price: 799,
        categoryId: catId,
        deliveryType: "REMOTE",
        inheritProviderPinCodes: true,
        status: "PUBLISHED",
      })
      .expect(201);

    remoteSvcId = remoteRes.body.service.id;
    expect(remoteRes.body.service.deliveryType).toBe("REMOTE");
    expect(remoteRes.body.service.servicePinCodes).toEqual([]);
    expect(remoteRes.body.service.inheritProviderPinCodes).toBe(false);

    // 2a. Onsite service inheriting provider PIN (400001)
    const inheritedRes = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", verifiedProvCookie)
      .send({
        title: "Desktop Troubleshooting - Onsite (Inherited)",
        description: "Onsite hardware diagnostics and workstation setup.",
        price: 1299,
        categoryId: catId,
        deliveryType: "ONSITE",
        inheritProviderPinCodes: true,
        servicePinCodes: [],
        status: "PUBLISHED",
      })
      .expect(201);

    inheritedOnsiteSvcId = inheritedRes.body.service.id;
    expect(inheritedRes.body.service.deliveryType).toBe("ONSITE");
    expect(inheritedRes.body.service.inheritProviderPinCodes).toBe(true);

    // 2b. Onsite service with service-specific PIN only (411001, inherit=false)
    const specificRes = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", verifiedProvCookie)
      .send({
        title: "Desktop Troubleshooting - Onsite (Pune Only)",
        description: "Onsite hardware repair exclusively in Pune 411001.",
        price: 1499,
        categoryId: catId,
        deliveryType: "ONSITE",
        inheritProviderPinCodes: false,
        servicePinCodes: ["411001"],
        status: "PUBLISHED",
      })
      .expect(201);

    specificOnsiteSvcId = specificRes.body.service.id;
    expect(specificRes.body.service.servicePinCodes).toEqual(["411001"]);
    expect(specificRes.body.service.inheritProviderPinCodes).toBe(false);

    // 3. Onsite service rejection without valid coverage
    await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", noPinProvCookie)
      .send({
        title: "Uncovered Onsite Service",
        description: "Attempting to publish onsite without any PIN coverage.",
        price: 599,
        categoryId: catId,
        deliveryType: "ONSITE",
        inheritProviderPinCodes: true,
        servicePinCodes: [],
        status: "PUBLISHED",
      })
      .expect(400);
  });

  it("4-9: enforces backend discovery for homepage, category, search, and provider listings across missing and specific PINs", async () => {
    // 4 & 7: Missing location -> REMOTE visible, ONSITE hidden across all discovery endpoints
    const searchNoLoc = await request(app.getHttpServer())
      .get(`/api/v1/services?category=${catSlug}`)
      .expect(200);
    const searchNoLocIds = (searchNoLoc.body.services as Array<{ id: string }>).map((s) => s.id);
    expect(searchNoLocIds).toContain(remoteSvcId);
    expect(searchNoLocIds).not.toContain(inheritedOnsiteSvcId);
    expect(searchNoLocIds).not.toContain(specificOnsiteSvcId);

    const catNoLoc = await request(app.getHttpServer())
      .get(`/api/v1/public/categories/${catSlug}`)
      .expect(200);
    const catNoLocIds = (catNoLoc.body.category.services as Array<{ id: string }>).map((s) => s.id);
    expect(catNoLocIds).toContain(remoteSvcId);
    expect(catNoLocIds).not.toContain(inheritedOnsiteSvcId);

    const provNoLoc = await request(app.getHttpServer())
      .get(`/api/v1/public/providers/${verifiedProvId}`)
      .expect(200);
    const provNoLocIds = (provNoLoc.body.provider.services as Array<{ id: string }>).map((s) => s.id);
    expect(provNoLocIds).toContain(remoteSvcId);
    expect(provNoLocIds).not.toContain(inheritedOnsiteSvcId);

    const homeNoLoc = await request(app.getHttpServer())
      .get("/api/v1/public/home")
      .expect(200);
    const homeNoLocServices = homeNoLoc.body.services as Array<{ deliveryType: string }>;
    expect(homeNoLocServices.every((s) => s.deliveryType === "REMOTE")).toBe(true);

    // 5, 6, 8: PIN 400001 -> REMOTE + inheritedOnsiteSvcId visible; specificOnsiteSvcId (411001) hidden
    const search400001 = await request(app.getHttpServer())
      .get(`/api/v1/services?category=${catSlug}&pinCode=400001`)
      .expect(200);
    const ids400001 = (search400001.body.services as Array<{ id: string }>).map((s) => s.id);
    expect(ids400001).toContain(remoteSvcId);
    expect(ids400001).toContain(inheritedOnsiteSvcId);
    expect(ids400001).not.toContain(specificOnsiteSvcId);

    // 5, 6, 9: PIN 411001 -> REMOTE + specificOnsiteSvcId visible; inheritedOnsiteSvcId (400001) hidden
    const cat411001 = await request(app.getHttpServer())
      .get(`/api/v1/public/categories/${catSlug}?pinCode=411001`)
      .expect(200);
    const catIds411001 = (cat411001.body.category.services as Array<{ id: string }>).map((s) => s.id);
    expect(catIds411001).toContain(remoteSvcId);
    expect(catIds411001).toContain(specificOnsiteSvcId);
    expect(catIds411001).not.toContain(inheritedOnsiteSvcId);

    // Uncovered PIN 110001 -> only REMOTE visible
    const prov110001 = await request(app.getHttpServer())
      .get(`/api/v1/public/providers/${verifiedProvId}?pinCode=110001`)
      .expect(200);
    const provIds110001 = (prov110001.body.provider.services as Array<{ id: string }>).map((s) => s.id);
    expect(provIds110001).toContain(remoteSvcId);
    expect(provIds110001).not.toContain(inheritedOnsiteSvcId);
    expect(provIds110001).not.toContain(specificOnsiteSvcId);

    // deliveryType=ONSITE with no location -> 0 results
    const onsiteNoLoc = await request(app.getHttpServer())
      .get(`/api/v1/services?category=${catSlug}&deliveryType=ONSITE`)
      .expect(200);
    expect(onsiteNoLoc.body.services).toEqual([]);

    // deliveryType=REMOTE with pinCode=110001 -> REMOTE still visible
    const remoteFilter = await request(app.getHttpServer())
      .get(`/api/v1/services?category=${catSlug}&deliveryType=REMOTE&pinCode=110001`)
      .expect(200);
    const remoteIds = (remoteFilter.body.services as Array<{ id: string }>).map((s) => s.id);
    expect(remoteIds).toContain(remoteSvcId);
  });

  it("10-11: preserves PIN settings on unrelated edits, validates conversion, and blocks unauthorized modification", async () => {
    // 11. Unauthorized provider modification rejected (403)
    await request(app.getHttpServer())
      .patch(`/api/v1/services/${specificOnsiteSvcId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", otherProvCookie)
      .send({ title: "Unauthorized Edit" })
      .expect(403);

    // Editing unrelated details preserves servicePinCodes and inheritProviderPinCodes
    const unrelatedEdit = await request(app.getHttpServer())
      .patch(`/api/v1/services/${specificOnsiteSvcId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", verifiedProvCookie)
      .send({ price: 1599 })
      .expect(200);
    expect(unrelatedEdit.body.service.servicePinCodes).toEqual(["411001"]);
    expect(unrelatedEdit.body.service.inheritProviderPinCodes).toBe(false);

    // 10. Create a draft service, convert ONSITE -> REMOTE -> ONSITE
    const convDraft = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", noPinProvCookie)
      .send({
        title: "Convertible Service",
        description: "Testing conversion between ONSITE and REMOTE delivery types.",
        price: 899,
        categoryId: catId,
        deliveryType: "ONSITE",
        status: "DRAFT",
      })
      .expect(201);
    const convId = convDraft.body.service.id as string;

    // Convert to REMOTE and publish without PINs -> succeeds
    const toRemote = await request(app.getHttpServer())
      .patch(`/api/v1/services/${convId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", noPinProvCookie)
      .send({ deliveryType: "REMOTE", status: "PUBLISHED" })
      .expect(200);
    expect(toRemote.body.service.deliveryType).toBe("REMOTE");
    expect(toRemote.body.service.inheritProviderPinCodes).toBe(false);

    // Convert published REMOTE -> ONSITE without PIN coverage -> rejected (400)
    await request(app.getHttpServer())
      .patch(`/api/v1/services/${convId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", noPinProvCookie)
      .send({ deliveryType: "ONSITE" })
      .expect(400);

    // Convert published REMOTE -> ONSITE with valid PIN -> succeeds
    const toOnsite = await request(app.getHttpServer())
      .patch(`/api/v1/services/${convId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", noPinProvCookie)
      .send({ deliveryType: "ONSITE", servicePinCodes: ["560001"] })
      .expect(200);
    expect(toOnsite.body.service.deliveryType).toBe("ONSITE");
    expect(toOnsite.body.service.servicePinCodes).toEqual(["560001"]);
  });

  it("12-13: preserves deliveryType on booking, allows REMOTE without PIN/address, validates ONSITE PIN, and blocks customer manipulation", async () => {
    const slotDate = futureDateStr(10);

    // 13a. REMOTE booking succeeds without servicePinCode or serviceAddress
    const remoteBooking = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: remoteSvcId,
        startDate: slotDate,
        timeSlot: "09:00 AM",
      })
      .expect(201);
    expect(remoteBooking.body.booking.deliveryType).toBe("REMOTE");
    expect(remoteBooking.body.booking.servicePinCode).toBeNull();
    expect(remoteBooking.body.booking.serviceAddress).toBeNull();

    // 12a. Customer delivery-type manipulation rejected (trying to book ONSITE as REMOTE)
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: specificOnsiteSvcId,
        startDate: slotDate,
        timeSlot: "10:30 AM",
        deliveryType: "REMOTE",
      })
      .expect(400);

    // 12b. Customer delivery-type manipulation rejected (trying to book REMOTE as ONSITE)
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: remoteSvcId,
        startDate: slotDate,
        timeSlot: "12:00 PM",
        deliveryType: "ONSITE",
      })
      .expect(400);

    // 13b. ONSITE booking fails without PIN or with uncovered PIN
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: specificOnsiteSvcId,
        startDate: slotDate,
        timeSlot: "10:30 AM",
        servicePinCode: "400001",
      })
      .expect(400);

    // 13c. ONSITE booking succeeds with covered PIN 411001
    const onsiteBooking = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: specificOnsiteSvcId,
        startDate: slotDate,
        timeSlot: "10:30 AM",
        servicePinCode: "411001",
        serviceAddress: "12 MG Road, Pune",
      })
      .expect(201);
    expect(onsiteBooking.body.booking.deliveryType).toBe("ONSITE");
    expect(onsiteBooking.body.booking.servicePinCode).toBe("411001");
  });
});
