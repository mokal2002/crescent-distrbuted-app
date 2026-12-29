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

function futureDateStr(daysAhead = 9): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().split("T")[0];
}

describeIfDb("Step 3: Freelancer Staff Classification & Skills Management (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  let provACookie: string;
  let provBCookie: string;
  let custCookie: string;

  let skillHwId: string;
  let skillWinId: string;
  let skillNetId: string;

  let serviceWithSkillsId: string;
  let serviceNoSkillsId: string;

  let regularStaffId: string;
  let regularStaffCookie: string;
  let freelancerStaffId: string;
  let freelancerStaffCookie: string;
  let inactiveStaffId: string;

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
    const pass = "Step3TestPass#123";
    const passwordHash = await bcrypt.hash(pass, 10);

    const cat = await prisma.category.create({
      data: { name: `Step3 Cat ${ts}`, slug: `step3-cat-${ts}`, isActive: true },
    });

    const provA = await prisma.user.create({
      data: {
        email: `s3-prova-${ts}@test.local`,
        passwordHash,
        name: "Step3 Provider A",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
        minBookingNoticeMinutes: 0,
      },
    });

    const provB = await prisma.user.create({
      data: {
        email: `s3-provb-${ts}@test.local`,
        passwordHash,
        name: "Step3 Provider B",
        role: "PROVIDER",
        isActive: true,
        isVerifiedProvider: true,
        servicePinCodes: ["400001"],
      },
    });

    const cust = await prisma.user.create({
      data: {
        email: `s3-cust-${ts}@test.local`,
        passwordHash,
        name: "Step3 Customer",
        role: "CUSTOMER",
        isActive: true,
      },
    });

    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Step3 Plan ${ts}`,
        slug: `step3-plan-${ts}`,
        price: 999,
        durationDays: 30,
        maxServices: 10,
      },
    });
    await prisma.providerSubscription.create({
      data: {
        providerId: provA.id,
        planId: plan.id,
        status: "ACTIVE",
        startsAt: new Date(Date.now() - 86_400_000),
        endsAt: new Date(Date.now() + 29 * 86_400_000),
      },
    });

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .set("Origin", ORIGIN)
        .send({ email, password: pass });
      expect(r.status).toBe(200);
      return extractCookie(r);
    };

    provACookie = await login(provA.email);
    provBCookie = await login(provB.email);
    custCookie = await login(cust.email);

    const skillsRes = await request(app.getHttpServer()).get("/api/v1/skills").expect(200);
    const skills = skillsRes.body.skills as Array<{ id: string; slug: string }>;
    skillHwId = skills.find((s) => s.slug === "desktop-hardware-troubleshooting")!.id;
    skillWinId = skills.find((s) => s.slug === "windows-troubleshooting")!.id;
    skillNetId = skills.find((s) => s.slug === "basic-networking")!.id;

    // Create service requiring 3 IT skills
    const svc1Res = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        title: "Desktop Troubleshooting",
        description: "Full desktop hardware, Windows, and networking troubleshooting.",
        price: 999,
        categoryId: cat.id,
        deliveryType: "REMOTE",
        requiredSkillIds: [skillHwId, skillWinId, skillNetId],
        status: "PUBLISHED",
      })
      .expect(201);
    serviceWithSkillsId = svc1Res.body.service.id;

    // Create legacy-style service with no required skills
    const svc2Res = await request(app.getHttpServer())
      .post("/api/v1/services")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        title: "General Consultation",
        description: "General consultation service without specific skill prerequisites.",
        price: 499,
        categoryId: cat.id,
        deliveryType: "REMOTE",
        status: "PUBLISHED",
      })
      .expect(201);
    serviceNoSkillsId = svc2Res.body.service.id;
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it("1-4 & 11: creates REGULAR (and default) and FREELANCER staff, edits details and approved skills directly", async () => {
    const pass = "Step3TestPass#123";
    const ts = Date.now();

    // 1 & 3. Create Regular staff (omitted staffType defaults to REGULAR)
    const regRes = await request(app.getHttpServer())
      .post("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        name: "Regular Staff A",
        email: `s3-reg-${ts}@test.local`,
        password: pass,
        role: "Senior Tech",
        skillIds: [skillHwId, skillWinId, skillNetId],
      })
      .expect(201);
    regularStaffId = regRes.body.member.id;
    expect(regRes.body.member.staffType).toBe("REGULAR");
    expect(regRes.body.member.approvedSkills).toHaveLength(3);

    // 2. Create Freelancer staff (initially only Windows skill)
    const freeRes = await request(app.getHttpServer())
      .post("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        name: "Freelancer Staff B",
        email: `s3-free-${ts}@test.local`,
        password: pass,
        role: "Freelance Specialist",
        staffType: "FREELANCER",
        bio: "Independent IT specialist",
        skillIds: [skillWinId],
      })
      .expect(201);
    freelancerStaffId = freeRes.body.member.id;
    expect(freeRes.body.member.staffType).toBe("FREELANCER");
    expect(freeRes.body.member.approvedSkills).toHaveLength(1);

    // Create deactivated staff member
    const inactRes = await request(app.getHttpServer())
      .post("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        name: "Inactive Staff C",
        staffType: "REGULAR",
        isActive: false,
        skillIds: [skillHwId, skillWinId, skillNetId],
      })
      .expect(201);
    inactiveStaffId = inactRes.body.member.id;

    // 4 & 11. Provider edits staff details & skills directly
    await request(app.getHttpServer())
      .patch("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({
        id: freelancerStaffId,
        bio: "Updated independent bio",
        skillIds: [skillWinId],
      })
      .expect(200);

    const regLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: `s3-reg-${ts}@test.local`, password: pass })
      .expect(200);
    regularStaffCookie = extractCookie(regLogin);

    const freeLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: `s3-free-${ts}@test.local`, password: pass })
      .expect(200);
    freelancerStaffCookie = extractCookie(freeLogin);
  });

  it("5-10 & 17-19: enforces skill request submission, duplicate protection, self-approval block, approval & rejection", async () => {
    // 5. Freelancer submits skill request to add Hardware + Networking
    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/staff/me/skill-requests")
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({
        addSkillIds: [skillHwId, skillNetId],
        notes: "Completed hardware and networking certifications.",
      })
      .expect(201);
    const reqId = reqRes.body.request.id as string;
    expect(reqRes.body.request.status).toBe("PENDING");

    // 19. Duplicate identical pending request rejected (409)
    await request(app.getHttpServer())
      .post("/api/v1/staff/me/skill-requests")
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({ addSkillIds: [skillNetId, skillHwId] })
      .expect(409);

    // 18. Staff cannot approve their own request or call provider PATCH /staff
    await request(app.getHttpServer())
      .patch(`/api/v1/staff/skill-requests/${reqId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({ status: "APPROVED" })
      .expect(403);

    await request(app.getHttpServer())
      .patch("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({ id: freelancerStaffId, staffType: "REGULAR" })
      .expect(403);

    // 17. Cross-provider isolation: Provider B cannot review Provider A's skill request or edit Provider A's staff
    await request(app.getHttpServer())
      .patch(`/api/v1/staff/skill-requests/${reqId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provBCookie)
      .send({ status: "APPROVED" })
      .expect(403);

    await request(app.getHttpServer())
      .patch("/api/v1/staff")
      .set("Origin", ORIGIN)
      .set("Cookie", provBCookie)
      .send({ id: regularStaffId, name: "Hijacked" })
      .expect(403);

    // 6. Pending skills are NOT eligible yet -> assigning freelancer to serviceWithSkillsId fails (400)
    const slotDate = futureDateStr(9);
    const bookRes = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie)
      .send({
        serviceId: serviceWithSkillsId,
        startDate: slotDate,
        timeSlot: "09:00 AM",
      })
      .expect(201);
    const bookingId = bookRes.body.booking.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freelancerStaffId })
      .expect(400);

    // 9 & 10. Provider rejects first request -> rejected skills remain ineligible
    await request(app.getHttpServer())
      .patch(`/api/v1/staff/skill-requests/${reqId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "REJECTED", reviewNotes: "Need certificate upload first." })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freelancerStaffId })
      .expect(400);

    // 7 & 8. Freelancer resubmits, provider approves -> approved skills become eligible immediately
    const req2Res = await request(app.getHttpServer())
      .post("/api/v1/staff/me/skill-requests")
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({ addSkillIds: [skillHwId, skillNetId] })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/staff/skill-requests/${req2Res.body.request.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ status: "APPROVED" })
      .expect(200);

    // 14. Eligible freelancer assignment & acceptance succeed
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freelancerStaffId })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${bookingId}`)
      .set("Origin", ORIGIN)
      .set("Cookie", freelancerStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(200);
  });

  it("12-16 & 20: enforces regular/freelancer/inactive eligibility and preserves legacy services without required skills", async () => {
    const slotDate = futureDateStr(11);

    // 15. Eligible regular staff assignment & acceptance succeed
    const book1 = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie)
      .send({
        serviceId: serviceWithSkillsId,
        startDate: slotDate,
        timeSlot: "10:30 AM",
      })
      .expect(201);

    // 16. Deactivated staff assignment rejected (400)
    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${book1.body.booking.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: inactiveStaffId })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${book1.body.booking.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: regularStaffId })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${book1.body.booking.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", regularStaffCookie)
      .send({ staffAction: "ACCEPT" })
      .expect(200);

    // 20. Service with no required skills preserves assignment for any active staff
    const book2 = await request(app.getHttpServer())
      .post("/api/v1/bookings")
      .set("Origin", ORIGIN)
      .set("Cookie", custCookie)
      .send({
        serviceId: serviceNoSkillsId,
        startDate: futureDateStr(12),
        timeSlot: "12:00 PM",
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/bookings/${book2.body.booking.id}`)
      .set("Origin", ORIGIN)
      .set("Cookie", provACookie)
      .send({ staffId: freelancerStaffId })
      .expect(200);
  });
});
