-- AlterTable
ALTER TABLE "Booking"
  ADD COLUMN "issueDescription" TEXT,
  ADD COLUMN "confirmationMethod" TEXT,
  ADD COLUMN "confirmedAt" TIMESTAMP(3),
  ADD COLUMN "confirmedById" TEXT;
