-- CreateEnum
CREATE TYPE "ServiceDeliveryType" AS ENUM ('REMOTE', 'ONSITE');

-- AlterTable
ALTER TABLE "Service" ADD COLUMN "deliveryType" "ServiceDeliveryType" NOT NULL DEFAULT 'ONSITE';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "deliveryType" "ServiceDeliveryType" NOT NULL DEFAULT 'ONSITE';

-- CreateIndex
CREATE INDEX "Service_deliveryType_idx" ON "Service"("deliveryType");

-- CreateIndex
CREATE INDEX "Service_status_deliveryType_idx" ON "Service"("status", "deliveryType");
