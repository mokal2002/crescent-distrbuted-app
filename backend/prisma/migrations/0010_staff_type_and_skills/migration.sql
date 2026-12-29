-- CreateEnum
CREATE TYPE "StaffType" AS ENUM ('REGULAR', 'FREELANCER');

-- CreateEnum
CREATE TYPE "SkillRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "StaffMember"
ADD COLUMN "bio" TEXT,
ADD COLUMN "staffType" "StaffType" NOT NULL DEFAULT 'REGULAR';

-- CreateTable
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceSkill" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffSkill" (
    "id" TEXT NOT NULL,
    "staffMemberId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffSkillRequest" (
    "id" TEXT NOT NULL,
    "staffMemberId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "requestedAddSkillIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requestedRemoveSkillIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "status" "SkillRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffSkillRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StaffMember_providerId_staffType_idx" ON "StaffMember"("providerId", "staffType");
CREATE UNIQUE INDEX "Skill_name_key" ON "Skill"("name");
CREATE UNIQUE INDEX "Skill_slug_key" ON "Skill"("slug");
CREATE INDEX "Skill_isActive_category_name_idx" ON "Skill"("isActive", "category", "name");
CREATE UNIQUE INDEX "ServiceSkill_serviceId_skillId_key" ON "ServiceSkill"("serviceId", "skillId");
CREATE INDEX "ServiceSkill_skillId_idx" ON "ServiceSkill"("skillId");
CREATE UNIQUE INDEX "StaffSkill_staffMemberId_skillId_key" ON "StaffSkill"("staffMemberId", "skillId");
CREATE INDEX "StaffSkill_skillId_idx" ON "StaffSkill"("skillId");
CREATE INDEX "StaffSkillRequest_providerId_status_createdAt_idx" ON "StaffSkillRequest"("providerId", "status", "createdAt");
CREATE INDEX "StaffSkillRequest_staffMemberId_status_createdAt_idx" ON "StaffSkillRequest"("staffMemberId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "ServiceSkill" ADD CONSTRAINT "ServiceSkill_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceSkill" ADD CONSTRAINT "ServiceSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffSkill" ADD CONSTRAINT "StaffSkill_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffSkill" ADD CONSTRAINT "StaffSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffSkillRequest" ADD CONSTRAINT "StaffSkillRequest_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed initial normalized skill catalogue (idempotent)
INSERT INTO "Skill" ("id", "name", "slug", "category", "isActive") VALUES
  ('skill_hw_troubleshoot', 'Desktop Hardware Troubleshooting', 'desktop-hardware-troubleshooting', 'IT & Computer', true),
  ('skill_win_troubleshoot', 'Windows Troubleshooting', 'windows-troubleshooting', 'IT & Computer', true),
  ('skill_basic_net', 'Basic Networking', 'basic-networking', 'IT & Computer', true),
  ('skill_mac_support', 'macOS & Laptop Support', 'macos-laptop-support', 'IT & Computer', true),
  ('skill_deep_clean', 'Deep Home Cleaning', 'deep-home-cleaning', 'Home Services', true),
  ('skill_plumbing', 'Plumbing & Leak Repair', 'plumbing-leak-repair', 'Home Services', true),
  ('skill_electrical', 'Electrical Wiring & Fixtures', 'electrical-wiring-fixtures', 'Home Services', true),
  ('skill_appliance', 'Appliance Diagnostics & Repair', 'appliance-diagnostics-repair', 'Home Services', true)
ON CONFLICT ("slug") DO NOTHING;
