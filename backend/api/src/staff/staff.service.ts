import { HttpException, Inject, Injectable } from "@nestjs/common";
import { Prisma, type PrismaClient } from "@crescent/db";
import {
  SkillRequestReviewSchema,
  StaffSkillRequestCreateSchema,
  StaffTypeSchema,
} from "@crescent/shared";
import { z } from "zod";
import { AuthService, PRISMA_CLIENT } from "../auth/auth.service";
import { AuthApiException, type SessionUser } from "../auth/auth.types";
import { enqueueOutboxEvents } from "../common/outbox";
import {
  getExistingBookingWindow,
  validateSchedulingRules,
} from "../common/scheduling";

const createStaffSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(30).optional(),
  role: z.string().max(80).optional(),
  bio: z.string().max(1000).optional(),
  staffType: StaffTypeSchema.default("REGULAR"),
  skillIds: z.array(z.string().min(1)).max(50).optional(),
  password: z.string().min(8).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

const updateStaffSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).nullable().optional(),
  role: z.string().max(80).nullable().optional(),
  bio: z.string().max(1000).nullable().optional(),
  staffType: StaffTypeSchema.optional(),
  skillIds: z.array(z.string().min(1)).max(50).optional(),
  isActive: z.boolean().optional(),
  workingHours: z.record(z.string(), z.any()).nullable().optional(),
  leaveDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .max(365)
    .optional(),
  serviceIds: z.array(z.string()).max(100).optional(),
  confirmConflicts: z.boolean().optional(),
});

@Injectable()
export class StaffService {
  constructor(
    @Inject(PRISMA_CLIENT) private readonly prisma: PrismaClient,
    private readonly authService: AuthService
  ) {}

  private async validateSkillIds(skillIds: string[]): Promise<string[]> {
    const unique = Array.from(new Set(skillIds.map((s) => s.trim()).filter(Boolean)));
    if (unique.length === 0) return [];
    const found = await this.prisma.skill.count({
      where: { id: { in: unique }, isActive: true },
    });
    if (found !== unique.length) {
      throw new AuthApiException("One or more selected skills are invalid.", 400);
    }
    return unique;
  }

  async listStaff(
    providerId: string,
    q?: string,
    active?: string,
    staffType?: string
  ) {
    const trimmedQ = q?.trim() || "";
    const where: Prisma.StaffMemberWhereInput = { providerId };
    if (active === "true") where.isActive = true;
    else if (active === "false") where.isActive = false;

    const normalizedType = staffType?.trim().toUpperCase();
    if (normalizedType === "REGULAR" || normalizedType === "FREELANCER") {
      where.staffType = normalizedType;
    }

    if (trimmedQ) {
      where.OR = [
        { name: { contains: trimmedQ, mode: "insensitive" } },
        { email: { contains: trimmedQ, mode: "insensitive" } },
        { role: { contains: trimmedQ, mode: "insensitive" } },
        { phone: { contains: trimmedQ, mode: "insensitive" } },
      ];
    }

    const members = await this.prisma.staffMember.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        approvedSkills: {
          include: {
            skill: { select: { id: true, name: true, slug: true, category: true } },
          },
        },
        skillRequests: {
          where: { status: "PENDING" },
          select: { id: true },
        },
        bookings: {
          orderBy: { startDate: "desc" },
          take: 10,
          select: {
            id: true,
            bookingNumber: true,
            status: true,
            staffAssignmentStatus: true,
            startDate: true,
            timeSlot: true,
            servicePinCode: true,
            service: { select: { title: true } },
          },
        },
      },
    });

    const staff = members.map((m) => {
      const completedJobs = m.bookings.filter(
        (b) => b.status === "COMPLETED"
      ).length;
      const pendingJobs = m.bookings.filter(
        (b) => !["COMPLETED", "CANCELLED", "EXPIRED"].includes(b.status)
      ).length;
      return {
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        role: m.role,
        bio: m.bio,
        staffType: m.staffType,
        avatarUrl: m.avatarUrl,
        userId: m.userId,
        isActive: m.isActive,
        workingHours: m.workingHours,
        leaveDates: m.leaveDates,
        serviceIds: m.serviceIds,
        approvedSkills: m.approvedSkills.map((s) => s.skill),
        pendingSkillRequestsCount: m.skillRequests.length,
        providerId: m.providerId,
        createdAt: m.createdAt,
        completedJobs,
        pendingJobs,
        recentBookings: m.bookings,
      };
    });

    return { staff };
  }

  async createStaff(providerId: string, body: unknown) {
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid staff details",
        400
      );
    }

    const normalizedEmail = parsed.data.email
      ? parsed.data.email.toLowerCase().trim()
      : null;
    if (normalizedEmail) {
      const existingStaffEmail = await this.prisma.staffMember.findFirst({
        where: { providerId, email: normalizedEmail },
      });
      if (existingStaffEmail) {
        throw new AuthApiException(
          "A staff member with this email already exists in your team.",
          409
        );
      }
    }

    let passwordHash: string | null = null;
    if (normalizedEmail && parsed.data.password) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existingUser) {
        throw new AuthApiException(
          "An account with this email already exists.",
          409
        );
      }
      passwordHash = await this.authService.hashPassword(parsed.data.password);
    }

    const validSkillIds = parsed.data.skillIds
      ? await this.validateSkillIds(parsed.data.skillIds)
      : [];

    const member = await this.prisma.$transaction(async (tx) => {
      let linkedUserId: string | null = null;
      if (normalizedEmail && passwordHash) {
        const staffUser = await tx.user.create({
          data: {
            email: normalizedEmail,
            passwordHash,
            name: parsed.data.name.trim(),
            phone: parsed.data.phone || null,
            role: "STAFF",
            employerId: providerId,
            isActive: parsed.data.isActive,
            emailVerified: new Date(),
          },
        });
        linkedUserId = staffUser.id;
      }

      const created = await tx.staffMember.create({
        data: {
          providerId,
          userId: linkedUserId,
          name: parsed.data.name.trim(),
          email: normalizedEmail,
          phone: parsed.data.phone || null,
          role: parsed.data.role || "Technician",
          bio: parsed.data.bio?.trim() || null,
          staffType: parsed.data.staffType,
          isActive: parsed.data.isActive,
        },
      });

      if (validSkillIds.length > 0) {
        await tx.staffSkill.createMany({
          data: validSkillIds.map((skillId) => ({
            staffMemberId: created.id,
            skillId,
            approvedById: providerId,
          })),
          skipDuplicates: true,
        });
      }

      return tx.staffMember.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          approvedSkills: {
            include: {
              skill: { select: { id: true, name: true, slug: true, category: true } },
            },
          },
        },
      });
    });

    return {
      member: {
        ...member,
        approvedSkills: member.approvedSkills.map((s) => s.skill),
      },
    };
  }

  async updateStaff(user: SessionUser, body: unknown) {
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid staff update",
        400
      );
    }

    const existing = await this.prisma.staffMember.findUnique({
      where: { id: parsed.data.id },
    });
    if (!existing) {
      throw new AuthApiException("Staff member not found", 404);
    }
    if (
      existing.providerId !== user.id &&
      user.role !== "ADMIN" &&
      user.role !== "SUPER_ADMIN"
    ) {
      throw new AuthApiException("Forbidden", 403);
    }

    const {
      id,
      confirmConflicts,
      serviceIds,
      skillIds,
      workingHours,
      leaveDates,
      ...basicUpdates
    } = parsed.data;

    const validSkillIds =
      skillIds !== undefined ? await this.validateSkillIds(skillIds) : undefined;

    if (serviceIds !== undefined && serviceIds.length > 0) {
      const ownedCount = await this.prisma.service.count({
        where: { id: { in: serviceIds }, providerId: existing.providerId },
      });
      if (ownedCount !== serviceIds.length) {
        throw new AuthApiException(
          "One or more selected services do not belong to this provider.",
          403
        );
      }
    }

    const scheduleTouched =
      workingHours !== undefined ||
      leaveDates !== undefined ||
      serviceIds !== undefined ||
      basicUpdates.isActive === false;

    if (scheduleTouched) {
      const upcoming = await this.prisma.booking.findMany({
        where: {
          staffId: id,
          startDate: { gte: new Date() },
          status: { notIn: ["COMPLETED", "CANCELLED", "EXPIRED"] },
        },
        select: {
          id: true,
          bookingNumber: true,
          startDate: true,
          endDate: true,
          timeSlot: true,
          service: {
            select: {
              id: true,
              title: true,
              durationMinutes: true,
              openingHours: true,
            },
          },
        },
      });

      const nextHours =
        workingHours !== undefined ? workingHours : existing.workingHours;
      const nextLeave =
        leaveDates !== undefined ? leaveDates : existing.leaveDates;
      const nextSkills =
        serviceIds !== undefined ? serviceIds : existing.serviceIds;

      const conflicts: {
        bookingId: string;
        bookingNumber: string;
        reason: string;
      }[] = [];
      for (const b of upcoming) {
        if (basicUpdates.isActive === false) {
          conflicts.push({
            bookingId: b.id,
            bookingNumber: b.bookingNumber,
            reason: "Staff member is assigned to this upcoming active booking.",
          });
          continue;
        }
        const win = getExistingBookingWindow(b, b.service.durationMinutes);
        const dateKey = `${win.startAt.getFullYear()}-${String(
          win.startAt.getMonth() + 1
        ).padStart(2, "0")}-${String(win.startAt.getDate()).padStart(2, "0")}`;
        const check = validateSchedulingRules({
          startAt: win.startAt,
          endAt: win.endAt,
          dateKey,
          service: { id: b.service.id, openingHours: b.service.openingHours },
          provider: {
            minBookingNoticeMinutes: 0,
            maxAdvanceBookingDays: 3650,
          },
          staff: {
            workingHours: nextHours,
            leaveDates: nextLeave,
            serviceIds: nextSkills,
          },
        });
        if (!check.ok) {
          conflicts.push({
            bookingId: b.id,
            bookingNumber: b.bookingNumber,
            reason: check.error,
          });
        }
      }

      if (conflicts.length > 0 && !confirmConflicts) {
        throw new HttpException(
          {
            error: `${conflicts.length} upcoming assigned booking(s) conflict with this schedule update.`,
            requiresConfirmation: true,
            conflicts,
          },
          409
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const m = await tx.staffMember.update({
        where: { id },
        data: {
          ...basicUpdates,
          ...(workingHours !== undefined
            ? {
                workingHours:
                  workingHours === null
                    ? Prisma.DbNull
                    : (workingHours as Prisma.InputJsonValue),
              }
            : {}),
          ...(leaveDates !== undefined ? { leaveDates } : {}),
          ...(serviceIds !== undefined ? { serviceIds } : {}),
        },
      });
      if (validSkillIds !== undefined) {
        await tx.staffSkill.deleteMany({ where: { staffMemberId: id } });
        if (validSkillIds.length > 0) {
          await tx.staffSkill.createMany({
            data: validSkillIds.map((skillId) => ({
              staffMemberId: id,
              skillId,
              approvedById: user.id,
            })),
            skipDuplicates: true,
          });
        }
      }
      if (m.userId) {
        await tx.user.update({
          where: { id: m.userId },
          data: {
            ...(basicUpdates.name ? { name: basicUpdates.name } : {}),
            ...(basicUpdates.phone !== undefined
              ? { phone: basicUpdates.phone }
              : {}),
            ...(basicUpdates.isActive !== undefined
              ? { isActive: basicUpdates.isActive }
              : {}),
          },
        });
      }
      return m;
    });

    if (updated.userId && basicUpdates.isActive === false) {
      await this.authService.revokeAllUserSessions(
        updated.userId,
        "STAFF_DEACTIVATED"
      );
    }

    return { member: updated };
  }

  async deleteStaff(user: SessionUser, id?: string) {
    if (!id) {
      throw new AuthApiException("Staff ID required", 400);
    }

    const existing = await this.prisma.staffMember.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AuthApiException("Staff member not found", 404);
    }
    if (
      existing.providerId !== user.id &&
      user.role !== "ADMIN" &&
      user.role !== "SUPER_ADMIN"
    ) {
      throw new AuthApiException("Forbidden", 403);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.booking.updateMany({
        where: { staffId: id, status: { notIn: ["COMPLETED", "CANCELLED"] } },
        data: { staffId: null, staffAssignmentStatus: "NONE" },
      });

      if (existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { isActive: false, employerId: null },
        });
      }

      const historicalBookings = await tx.booking.count({
        where: { staffId: id, status: { in: ["COMPLETED", "CANCELLED"] } },
      });

      if (historicalBookings > 0) {
        await tx.staffMember.update({
          where: { id },
          data: { isActive: false },
        });
        return { archived: true };
      }

      await tx.staffMember.delete({ where: { id } });
      return { archived: false };
    });

    if (existing.userId) {
      await this.authService.revokeAllUserSessions(
        existing.userId,
        "STAFF_DELETED"
      );
    }

    return { ok: true, ...result };
  }

  async listSkillRequests(providerId: string, status?: string) {
    const normalizedStatus = status?.trim().toUpperCase();
    const where: Prisma.StaffSkillRequestWhereInput = { providerId };
    if (
      normalizedStatus === "PENDING" ||
      normalizedStatus === "APPROVED" ||
      normalizedStatus === "REJECTED"
    ) {
      where.status = normalizedStatus;
    }

    const requests = await this.prisma.staffSkillRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        staffMember: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            staffType: true,
          },
        },
      },
    });

    const allSkillIds = Array.from(
      new Set(
        requests.flatMap((r) => [
          ...r.requestedAddSkillIds,
          ...r.requestedRemoveSkillIds,
        ])
      )
    );
    const skills = allSkillIds.length
      ? await this.prisma.skill.findMany({
          where: { id: { in: allSkillIds } },
          select: { id: true, name: true, slug: true, category: true },
        })
      : [];
    const skillMap = new Map(skills.map((s) => [s.id, s]));

    return {
      requests: requests.map((r) => ({
        ...r,
        addSkills: r.requestedAddSkillIds
          .map((sid) => skillMap.get(sid))
          .filter(Boolean),
        removeSkills: r.requestedRemoveSkillIds
          .map((sid) => skillMap.get(sid))
          .filter(Boolean),
      })),
    };
  }

  async reviewSkillRequest(user: SessionUser, requestId: string, body: unknown) {
    const parsed = SkillRequestReviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid skill review payload",
        400
      );
    }

    const existing = await this.prisma.staffSkillRequest.findUnique({
      where: { id: requestId },
      include: {
        staffMember: {
          select: { id: true, name: true, userId: true, providerId: true },
        },
      },
    });
    if (!existing) {
      throw new AuthApiException("Skill request not found", 404);
    }
    if (
      existing.providerId !== user.id &&
      user.role !== "ADMIN" &&
      user.role !== "SUPER_ADMIN"
    ) {
      throw new AuthApiException("Forbidden", 403);
    }
    if (existing.status !== "PENDING") {
      throw new AuthApiException(
        `Skill request has already been ${existing.status.toLowerCase()}.`,
        409
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (parsed.data.status === "APPROVED") {
        if (existing.requestedRemoveSkillIds.length > 0) {
          await tx.staffSkill.deleteMany({
            where: {
              staffMemberId: existing.staffMemberId,
              skillId: { in: existing.requestedRemoveSkillIds },
            },
          });
        }
        if (existing.requestedAddSkillIds.length > 0) {
          await tx.staffSkill.createMany({
            data: existing.requestedAddSkillIds.map((skillId) => ({
              staffMemberId: existing.staffMemberId,
              skillId,
              approvedById: user.id,
            })),
            skipDuplicates: true,
          });
        }
      }

      const reviewed = await tx.staffSkillRequest.update({
        where: { id: requestId },
        data: {
          status: parsed.data.status,
          reviewedById: user.id,
          reviewNotes: parsed.data.reviewNotes?.trim() || null,
          reviewedAt: new Date(),
        },
      });

      if (existing.staffMember.userId) {
        await enqueueOutboxEvents(tx, [
          {
            idempotencyKey: `skill-req:reviewed:${requestId}:${parsed.data.status}`,
            eventType: "SKILL_REQUEST_REVIEWED",
            recipientId: existing.staffMember.userId,
            title:
              parsed.data.status === "APPROVED"
                ? "Skill Request Approved"
                : "Skill Request Rejected",
            body:
              parsed.data.status === "APPROVED"
                ? "Your requested skill changes were approved by your provider."
                : `Your requested skill changes were declined${parsed.data.reviewNotes ? `: ${parsed.data.reviewNotes}` : "."}`,
            notificationType: "SYSTEM",
            link: "/dashboard?tab=profile",
            metadata: { requestId, status: parsed.data.status },
          },
        ]);
      }

      return reviewed;
    });

    return { request: updated };
  }

  async getMyStaffProfile(userId: string) {
    const member = await this.prisma.staffMember.findUnique({
      where: { userId },
      include: {
        provider: {
          select: { id: true, name: true, businessName: true, city: true },
        },
        approvedSkills: {
          include: {
            skill: { select: { id: true, name: true, slug: true, category: true } },
          },
        },
        skillRequests: {
          orderBy: { createdAt: "desc" },
          take: 25,
        },
      },
    });
    if (!member) {
      throw new AuthApiException("Staff profile not found", 404);
    }

    const allReqSkillIds = Array.from(
      new Set(
        member.skillRequests.flatMap((r) => [
          ...r.requestedAddSkillIds,
          ...r.requestedRemoveSkillIds,
        ])
      )
    );
    const skills = allReqSkillIds.length
      ? await this.prisma.skill.findMany({
          where: { id: { in: allReqSkillIds } },
          select: { id: true, name: true, slug: true, category: true },
        })
      : [];
    const skillMap = new Map(skills.map((s) => [s.id, s]));

    return {
      member: {
        id: member.id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        role: member.role,
        bio: member.bio,
        staffType: member.staffType,
        isActive: member.isActive,
        provider: member.provider,
        approvedSkills: member.approvedSkills.map((s) => s.skill),
      },
      skillRequests: member.skillRequests.map((r) => ({
        ...r,
        addSkills: r.requestedAddSkillIds
          .map((sid) => skillMap.get(sid))
          .filter(Boolean),
        removeSkills: r.requestedRemoveSkillIds
          .map((sid) => skillMap.get(sid))
          .filter(Boolean),
      })),
    };
  }

  async submitSkillRequest(userId: string, body: unknown) {
    const parsed = StaffSkillRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AuthApiException(
        parsed.error.issues[0]?.message || "Invalid skill request payload",
        400
      );
    }

    const member = await this.prisma.staffMember.findUnique({
      where: { userId },
      include: {
        approvedSkills: { select: { skillId: true } },
      },
    });
    if (!member) {
      throw new AuthApiException("Staff profile not found", 404);
    }
    if (!member.isActive) {
      throw new AuthApiException(
        "Inactive staff members cannot submit skill change requests.",
        403
      );
    }

    const rawAdd = await this.validateSkillIds(parsed.data.addSkillIds);
    const rawRemove = await this.validateSkillIds(parsed.data.removeSkillIds);

    const approvedSet = new Set(member.approvedSkills.map((s) => s.skillId));
    const addSkillIds = rawAdd.filter((id) => !approvedSet.has(id)).sort();
    const removeSkillIds = rawRemove.filter((id) => approvedSet.has(id)).sort();

    if (addSkillIds.length === 0 && removeSkillIds.length === 0) {
      throw new AuthApiException(
        "No effective skill additions or removals were requested.",
        400
      );
    }

    const pendingRequests = await this.prisma.staffSkillRequest.findMany({
      where: { staffMemberId: member.id, status: "PENDING" },
      select: {
        id: true,
        requestedAddSkillIds: true,
        requestedRemoveSkillIds: true,
      },
    });

    const addKey = addSkillIds.join(",");
    const remKey = removeSkillIds.join(",");
    const duplicate = pendingRequests.find(
      (r) =>
        [...r.requestedAddSkillIds].sort().join(",") === addKey &&
        [...r.requestedRemoveSkillIds].sort().join(",") === remKey
    );
    if (duplicate) {
      throw new AuthApiException(
        "An identical skill change request is already pending provider approval.",
        409
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.staffSkillRequest.create({
        data: {
          staffMemberId: member.id,
          providerId: member.providerId,
          requestedAddSkillIds: addSkillIds,
          requestedRemoveSkillIds: removeSkillIds,
          notes: parsed.data.notes?.trim() || null,
          status: "PENDING",
        },
      });

      await enqueueOutboxEvents(tx, [
        {
          idempotencyKey: `skill-req:created:${req.id}:${member.providerId}`,
          eventType: "SKILL_CHANGE_REQUESTED",
          recipientId: member.providerId,
          title: "Staff Skill Change Request",
          body: `${member.name} (${member.staffType}) requested skill updates for your approval.`,
          notificationType: "SYSTEM",
          link: "/dashboard?tab=staff",
          metadata: { requestId: req.id, staffMemberId: member.id },
        },
      ]);

      return req;
    });

    return { request: created };
  }

  async getMyOffers(userId: string) {
    const member = await this.prisma.staffMember.findFirst({
      where: { userId, isActive: true },
      select: { id: true, providerId: true, staffType: true },
    });

    if (!member) {
      return { offers: [] };
    }

    const rawOffers = await this.prisma.staffBookingOffer.findMany({
      where: {
        staffMemberId: member.id,
        providerId: member.providerId,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        booking: {
          select: {
            id: true,
            bookingNumber: true,
            status: true,
            deliveryType: true,
            startDate: true,
            timeSlot: true,
            issueDescription: true,
            servicePinCode: true,
            service: { select: { id: true, title: true, durationMinutes: true } },
            provider: { select: { id: true, name: true, businessName: true } },
          },
        },
      },
    });

    const offers = rawOffers.map((o) => ({
      ...o,
      booking: {
        ...o.booking,
        issueDescription:
          o.status === "PENDING" || o.status === "ACCEPTED"
            ? o.booking.issueDescription
            : null,
      },
    }));

    return { offers };
  }
}
