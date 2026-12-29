-- CreateEnum
CREATE TYPE "StaffAssignmentMode" AS ENUM ('MANUAL', 'AUTOMATIC');

-- CreateEnum
CREATE TYPE "StaffBookingOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "staffAssignmentMode" "StaffAssignmentMode" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "initialOfferDelayMinutes" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "staffOfferTimeoutMinutes" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "Booking"
  ADD COLUMN "autoOfferScheduledAt" TIMESTAMP(3),
  ADD COLUMN "autoOfferDispatchedAt" TIMESTAMP(3),
  ADD COLUMN "autoOfferAttempt" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "autoOfferStatus" TEXT;

-- CreateTable
CREATE TABLE "StaffBookingOffer" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "staffMemberId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "status" "StaffBookingOfferStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "respondedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "StaffBookingOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Booking_autoOfferStatus_autoOfferScheduledAt_idx" ON "Booking"("autoOfferStatus", "autoOfferScheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "StaffBookingOffer_bookingId_staffMemberId_attempt_key" ON "StaffBookingOffer"("bookingId", "staffMemberId", "attempt");

-- CreateIndex
CREATE INDEX "StaffBookingOffer_bookingId_status_idx" ON "StaffBookingOffer"("bookingId", "status");

-- CreateIndex
CREATE INDEX "StaffBookingOffer_staffMemberId_status_expiresAt_idx" ON "StaffBookingOffer"("staffMemberId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "StaffBookingOffer_status_expiresAt_idx" ON "StaffBookingOffer"("status", "expiresAt");

-- AddForeignKey
ALTER TABLE "StaffBookingOffer" ADD CONSTRAINT "StaffBookingOffer_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffBookingOffer" ADD CONSTRAINT "StaffBookingOffer_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
