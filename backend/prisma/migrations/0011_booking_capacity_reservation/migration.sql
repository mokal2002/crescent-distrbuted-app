-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "capacityReservedStaffId" TEXT;

-- CreateIndex
CREATE INDEX "Booking_capacityReservedStaffId_startDate_idx" ON "Booking"("capacityReservedStaffId", "startDate");
