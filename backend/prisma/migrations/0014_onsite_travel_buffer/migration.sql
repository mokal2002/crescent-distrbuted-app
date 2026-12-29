-- CreateEnum
CREATE TYPE "TravelCalculationMode" AS ENUM ('FIXED', 'DISTANCE_BASED');

-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "travelCalculationMode" "TravelCalculationMode" NOT NULL DEFAULT 'FIXED',
  ADD COLUMN "fixedTravelBufferMinutes" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "travelSafetyMarginMinutes" INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN "travelFallbackBufferMinutes" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "CustomerAddress"
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Booking"
  ADD COLUMN "serviceLatitude" DOUBLE PRECISION,
  ADD COLUMN "serviceLongitude" DOUBLE PRECISION;
