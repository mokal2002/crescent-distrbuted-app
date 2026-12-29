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

describeIfDb("Step 5: Provider Booking Confirmation & Customer Communication (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let customerCookie: string;
  let customerId: string;
  let provACookie: string;
  let provAId: string;
  let provBCookie: string;
  let staffCookie: string;
  let staffId: string;

  let onsiteServiceId: string;
  let remoteServiceId: string;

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
    const pass = "Step5TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: { name: `Step5 Cat ${ts}`, slug: `step5-cat-${ts}`, isActive: true },
    });

    const cust = await prisma.user.create({
      data: {
        email: `s5-cust-${ts}@test.local`,
        passwordHash,
        name: "Step5 Customer",
        phone: "+919876543210",
        role: "CUSTOMER",
        isActive: true,
      },
    });
    customerId = cust.id;

    const provA = await prisma.user.create({
      data: {
        email: `s5-prova-${ts}@test.local`,
        passwordHash,
        name: "Step5 Provider A",
        businessName: "Crescent IT Care",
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
        email: `s5-provb-${ts}@test.local`,
        passwordHash,
        name: "Step5 Provider B",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
        workingHours: buildAllDaysWorkingHours(),
      },
    });

    const staffUser = await prisma.user.create({
      data: {
        email: `s5-staff-${ts}@test.local`,
        passwordHash,
        name: "Step5 Staff Tech",
        role: "STAFF",
        isActive: true,
      },
    });

    // 2 eligible staff for provA so capacity starts at 2
    const st1 = await prisma.staffMember.create({
      data: {
        name: "Step5 Tech One",
        staffType: "REGULAR",
        providerId: provAId,
        userId: staffUser.id,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });
    staffId = st1.id;

    await prisma.staffMember.create({
      data: {
        name: "Step5 Tech Two",
        staffType: "FREELANCER",
        providerId: provAId,
        isActive: true,
        workingHours: buildAllDaysWorkingHours(),
      },
    });

    const onsite = await prisma.service.create({
      data: {
        title: `Step5 Onsite PC Repair ${ts}`,
        slug: `step5-onsite-${ts}`,
        description: "Onsite hardware repair",
        price: 700,
        durationMinutes: 60,
        deliveryType: "ONSITE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: cat.id,
        inheritProviderPinCodes: true,
      },
    });
    onsiteServiceId = onsite.id;

    const remote = await prisma.service.create({
      data: {
        title: `Step5 Remote Support ${ts}`,
        slug: `step5-remote-${ts}`,
        description: "Remote OS troubleshooting",
        price: 500,
        durationMinutes: 60,
        deliveryType: "REMOTE",
        status: "PUBLISHED",
        providerId: provAId,
        categoryId: cat.id,
      },
    });
    remoteServiceId = remote.id;

    customerCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: cust.email, password: pass })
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
    staffCookie = extractCookie(
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email: staffUser.email, password: pass })
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it("1-5, 15: customer submits ONSITE (with issueDescription & address) and REMOTE (no address); provider sees details & capacity reserved immediately", async () => {
    const date = futureDateStr(10);
    const slot = "10:30 AM";

    // Onsite booking with issueDescription
    const onsiteRes = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: onsiteServiceId,
        startDate: date,
        timeSlot: slot,
        serviceAddress: "Flat 402, Tech Park, Mumbai",
        servicePinCode: "400001",
        issueDescription: "Laptop BSOD CRITICAL_PROCESS_DIED on boot.",
        notes: "Ring doorbell twice",
      })
      .expect(201);

    const onsiteId = onsiteRes.body.booking.id as string;
    expect(onsiteRes.body.booking.issueDescription).toBe(
      "Laptop BSOD CRITICAL_PROCESS_DIED on boot."
    );
    expect(onsiteRes.body.booking.staffId).toBeNull();

    // Pending confirmation preserves capacity (2 -> 1)
    const avail1 = await request(app.getHttpServer())
      .get(`/api/v1/services/${onsiteServiceId}/availability?date=${date}`)
      .expect(200);
    expect(
      avail1.body.slots.find((s: any) => s.timeSlot === slot).availableCapacity
    ).toBe(1);

    // Remote booking does not require address/PIN
    const remoteRes = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({
        serviceId: remoteServiceId,
        startDate: date,
        timeSlot: "12:00 PM",
        issueDescription: "VPN client error 809 on Windows 11",
      })
      .expect(201);
    expect(remoteRes.body.booking.deliveryType).toBe("REMOTE");
    expect(remoteRes.body.booking.serviceAddress).toBeNull();

    // Provider sees booking request, customer phone, address, issueDescription
    const listRes = await request(app.getHttpServer())
      .get("/api/v1/bookings?scope=provider")
      .set("Cookie", provACookie)
      .expect(200);
    const found = listRes.body.bookings.find((b: any) => b.id === onsiteId);
    expect(found).toBeTruthy();
    expect(found.customer.phone).toBe("+919876543210");
    expect(found.serviceAddress).toBe("Flat 402, Tech Park, Mumbai");
    expect(found.issueDescription).toBe(
      "Laptop BSOD CRITICAL_PROCESS_DIED on boot."
    );

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/bookings/${onsiteId}`)
      .set("Cookie", provACookie)
      .expect(200);
    expect(detailRes.body.booking.customer.phone).toBe("+919876543210");
    expect(detailRes.body.booking.issueDescription).toBe(
      "Laptop BSOD CRITICAL_PROCESS_DIED on boot."
    );

    // BOOKING_CREATED outbox event exists for provider
    const createdOutbox = await prisma.notificationOutbox.findFirst({
      where: {
        idempotencyKey: `booking:created:${onsiteId}:provider:${provAId}`,
      },
    });
    expect(createdOutbox).toBeTruthy();
  });

  it("6-13, 16-18, 20: confirmation via PHONE/WHATSAPP/IN_APP_CHAT, authz, idempotency, outbox, no double-count, staff assign after confirm", async () => {
    const date = futureDateStr(11);
    const slot = "09:00 AM";

    const createForSlot = async (tSlot: string) =>
      request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({
          serviceId: remoteServiceId,
          startDate: date,
          timeSlot: tSlot,
          issueDescription: `Issue for ${tSlot}`,
        })
        .expect(201);

    const bPhone = (await createForSlot(slot)).body.booking;
    const bWa = (await createForSlot("02:00 PM")).body.booking;
    const bChat = (await createForSlot("03:30 PM")).body.booking;

    // 10-11, 18: unauthorized provider, customer, and staff cannot confirm or view
    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${bPhone.id}`)
      .set("Cookie", provBCookie)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provBCookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", staffCookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(403);

    // 6 & 9: Confirm via PHONE + internalNote (hidden from customer)
    const confirmPhoneRes = await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        status: "CONFIRMED",
        confirmationMethod: "PHONE",
        confirmationNote: "Internal: customer prefers morning callback",
      })
      .expect(200);
    expect(confirmPhoneRes.body.booking.status).toBe("CONFIRMED");
    expect(confirmPhoneRes.body.booking.confirmationMethod).toBe("PHONE");
    expect(confirmPhoneRes.body.booking.confirmedById).toBe(provAId);
    expect(confirmPhoneRes.body.booking.confirmedAt).toBeTruthy();

    // Customer view strips internalNote
    const custView = await request(app.getHttpServer())
      .get(`/api/v1/bookings/${bPhone.id}`)
      .set("Cookie", customerCookie)
      .expect(200);
    const historyJson = JSON.stringify(custView.body.booking.statusHistory || []);
    expect(historyJson).not.toContain("Internal: customer prefers morning callback");

    // 12 & 20: Customer receives BOOKING_CONFIRMED outbox notification
    const confOutbox = await prisma.notificationOutbox.findMany({
      where: {
        idempotencyKey: `booking:${bPhone.id}:confirmed`,
      },
    });
    expect(confOutbox.length).toBe(1);
    expect(confOutbox[0].recipientId).toBe(customerId);

    // 13: Duplicate confirmation is idempotent and does not duplicate outbox
    const dupConfirm = await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "PHONE" })
      .expect(200);
    expect(dupConfirm.body.booking.confirmedAt).toBe(
      confirmPhoneRes.body.booking.confirmedAt
    );
    const confOutboxAfterDup = await prisma.notificationOutbox.findMany({
      where: { idempotencyKey: `booking:${bPhone.id}:confirmed` },
    });
    expect(confOutboxAfterDup.length).toBe(1);

    // 16: Confirmation does not double-count capacity (2 - 1 = 1 remaining)
    const availAfterConfirm = await request(app.getHttpServer())
      .get(`/api/v1/services/${remoteServiceId}/availability?date=${date}`)
      .expect(200);
    expect(
      availAfterConfirm.body.slots.find((s: any) => s.timeSlot === slot)
        .availableCapacity
    ).toBe(1);

    // 17: Staff assignment after confirmation transfers reservation cleanly
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bPhone.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId })
      .expect(200);
    const dbAfterAssign = await prisma.booking.findUnique({
      where: { id: bPhone.id },
      select: { staffId: true, capacityReservedStaffId: true },
    });
    expect(dbAfterAssign?.staffId).toBe(staffId);
    expect(dbAfterAssign?.capacityReservedStaffId).toBeNull();

    // 7 & 8: Confirm via WHATSAPP and IN_APP_CHAT
    const confirmWa = await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bWa.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "WHATSAPP" })
      .expect(200);
    expect(confirmWa.body.booking.confirmationMethod).toBe("WHATSAPP");

    const confirmChat = await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bChat.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CONFIRMED", confirmationMethod: "IN_APP_CHAT" })
      .expect(200);
    expect(confirmChat.body.booking.confirmationMethod).toBe("IN_APP_CHAT");
  });

  it("14, 19: cancellation releases reserved capacity; rescheduling preserves capacity transfer", async () => {
    const date = futureDateStr(12);
    const slot1 = "09:00 AM";
    const slot2 = "05:00 PM";

    const b = (
      await request(app.getHttpServer())
        .post("/api/v1/bookings")
        .set("Origin", ORIGIN)
        .set("Cookie", customerCookie)
        .send({
          serviceId: remoteServiceId,
          startDate: date,
          timeSlot: slot1,
          issueDescription: "Printer driver issue",
        })
        .expect(201)
    ).body.booking;

    // Reschedule slot1 -> slot2
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", customerCookie)
      .send({ startDate: date, timeSlot: slot2 })
      .expect(200);

    const availAfterResched = await request(app.getHttpServer())
      .get(`/api/v1/services/${remoteServiceId}/availability?date=${date}`)
      .expect(200);
    expect(
      availAfterResched.body.slots.find((s: any) => s.timeSlot === slot1)
        .availableCapacity
    ).toBe(2);
    expect(
      availAfterResched.body.slots.find((s: any) => s.timeSlot === slot2)
        .availableCapacity
    ).toBe(1);

    // Cancel -> releases slot2 capacity
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${b.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "CANCELLED", cancellationReason: "Customer requested cancel" })
      .expect(200);

    const availAfterCancel = await request(app.getHttpServer())
      .get(`/api/v1/services/${remoteServiceId}/availability?date=${date}`)
      .expect(200);
    expect(
      availAfterCancel.body.slots.find((s: any) => s.timeSlot === slot2)
        .availableCapacity
    ).toBe(2);
  });
});
