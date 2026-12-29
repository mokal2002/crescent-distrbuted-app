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

function futureDateStr(daysAhead = 7): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().split("T")[0];
}

describeIfDb("Step 2: Location, Saved Addresses & Geocoding Proxy (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let custACookie: string;
  let custBCookie: string;
  let onsiteSvcId: string;
  let remoteSvcId: string;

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
    const pass = "Step2TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: {
        name: `Step2 Cat ${ts}`,
        slug: `step2-cat-${ts}`,
        isActive: true,
      },
    });

    const prov = await prisma.user.create({
      data: {
        email: `s2-prov-${ts}@test.local`,
        passwordHash,
        name: "Step2 Provider",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400071"],
      },
    });

    const custA = await prisma.user.create({
      data: {
        email: `s2-custa-${ts}@test.local`,
        passwordHash,
        name: "Step2 Customer A",
        role: "CUSTOMER",
        isActive: true,
      },
    });

    const custB = await prisma.user.create({
      data: {
        email: `s2-custb-${ts}@test.local`,
        passwordHash,
        name: "Step2 Customer B",
        role: "CUSTOMER",
        isActive: true,
      },
    });

    const onsite = await prisma.service.create({
      data: {
        title: "Step2 Onsite Mumbai",
        slug: `s2-onsite-${ts}`,
        description: "Onsite service in 400071 Chembur Mumbai.",
        price: 999,
        status: "PUBLISHED",
        deliveryType: "ONSITE",
        servicePinCodes: ["400071"],
        inheritProviderPinCodes: false,
        providerId: prov.id,
        categoryId: cat.id,
      },
    });
    onsiteSvcId = onsite.id;

    const remote = await prisma.service.create({
      data: {
        title: "Step2 Remote Support",
        slug: `s2-remote-${ts}`,
        description: "Remote support available everywhere.",
        price: 499,
        status: "PUBLISHED",
        deliveryType: "REMOTE",
        servicePinCodes: [],
        inheritProviderPinCodes: false,
        providerId: prov.id,
        categoryId: cat.id,
      },
    });
    remoteSvcId = remote.id;

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email, password: pass });
      expect(r.status).toBe(200);
      return extractCookie(r);
    };

    custACookie = await login(custA.email);
    custBCookie = await login(custB.email);
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it("1-5 & 8-9: manages saved addresses, default switching, PIN validation, and blocks cross-customer IDOR", async () => {
    // Reject invalid Indian PIN code
    await request(app.getHttpServer())
      .post("/api/v1/addresses")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        label: "Home",
        houseNumber: "101",
        street: "MG Road",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "012345",
      })
      .expect(400);

    // Create first address (auto-default)
    const create1 = await request(app.getHttpServer())
      .post("/api/v1/addresses")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        label: "Home",
        houseNumber: "402",
        street: "Chembur Naka",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400071",
      })
      .expect(201);
    const addr1Id = create1.body.address.id as string;
    expect(create1.body.address.isDefault).toBe(true);

    // Create second address (Work, outside 400071)
    const create2 = await request(app.getHttpServer())
      .post("/api/v1/addresses")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        label: "Work",
        houseNumber: "8B",
        street: "Bandra Kurla Complex",
        city: "Mumbai",
        state: "Maharashtra",
        pinCode: "400051",
      })
      .expect(201);
    const addr2Id = create2.body.address.id as string;
    expect(create2.body.address.isDefault).toBe(false);

    // Edit & set second address as default
    const patch2 = await request(app.getHttpServer())
      .patch(`/api/v1/addresses/${addr2Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({ isDefault: true, landmark: "Near Jio Garden" })
      .expect(200);
    expect(patch2.body.address.isDefault).toBe(true);
    expect(patch2.body.address.landmark).toBe("Near Jio Garden");

    // Verify Customer B cannot see, edit, or delete Customer A's addresses
    const listB = await request(app.getHttpServer())
      .get("/api/v1/addresses")
      .set("Cookie", custBCookie)
      .expect(200);
    expect(listB.body.addresses).toEqual([]);

    await request(app.getHttpServer())
      .patch(`/api/v1/addresses/${addr1Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", custBCookie)
      .send({ label: "Hijacked" })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/addresses/${addr1Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", custBCookie)
      .expect(404);

    // Restore addr1 as default for booking test
    await request(app.getHttpServer())
      .patch(`/api/v1/addresses/${addr1Id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({ isDefault: true })
      .expect(200);

    // 19-21: Booking integration + ownership enforcement
    const slotDate = futureDateStr(8);

    // Customer B cannot use Customer A's savedAddressId
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custBCookie)
      .send({
        serviceId: onsiteSvcId,
        startDate: slotDate,
        timeSlot: "09:00 AM",
        savedAddressId: addr1Id,
      })
      .expect(404);

    // Uncovered saved address (400051) rejected for 400071 onsite service
    await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: onsiteSvcId,
        startDate: slotDate,
        timeSlot: "09:00 AM",
        savedAddressId: addr2Id,
      })
      .expect(400);

    // Covered saved address (400071) succeeds without repeating PIN
    const onsiteBook = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: onsiteSvcId,
        startDate: slotDate,
        timeSlot: "09:00 AM",
        savedAddressId: addr1Id,
      })
      .expect(201);
    expect(onsiteBook.body.booking.servicePinCode).toBe("400071");
    expect(onsiteBook.body.booking.deliveryType).toBe("ONSITE");

    // Remote booking succeeds without savedAddressId or PIN
    const remoteBook = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custACookie)
      .send({
        serviceId: remoteSvcId,
        startDate: slotDate,
        timeSlot: "10:30 AM",
      })
      .expect(201);
    expect(remoteBook.body.booking.deliveryType).toBe("REMOTE");
    expect(remoteBook.body.booking.servicePinCode).toBeNull();
  });

  it("10-13: validates geocoding search/reverse parameters and handles missing PIN & upstream failure cleanly", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/location/search?q=a")
      .expect(400);

    await request(app.getHttpServer())
      .get("/api/v1/location/reverse?lat=999&lon=72.8")
      .expect(400);

    const origFetch = globalThis.fetch;
    try {
      // Mocked reverse geocode without valid Indian PIN -> pinCode: null, pinCodeReliable: false
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            display_name: "Chembur, Mumbai, Maharashtra, India",
            lat: "19.0522",
            lon: "72.9005",
            address: {
              suburb: "Chembur",
              city: "Mumbai",
              state: "Maharashtra",
              country: "India",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      const noPinRes = await request(app.getHttpServer())
        .get("/api/v1/location/reverse?lat=19.0522&lon=72.9005")
        .expect(200);
      expect(noPinRes.body.location.city).toBe("Mumbai");
      expect(noPinRes.body.location.pinCode).toBeNull();
      expect(noPinRes.body.location.pinCodeReliable).toBe(false);

      // Mocked upstream failure -> 502 fallback
      globalThis.fetch = (async () =>
        new Response("Upstream error", { status: 503 })) as typeof fetch;

      await request(app.getHttpServer())
        .get("/api/v1/location/reverse?lat=19.0522&lon=72.9005")
        .expect(502);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
