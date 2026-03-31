CREATE TABLE "PlatformConfig" (
  "id" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "updatedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PlatformConfig_pkey" PRIMARY KEY ("id")
);
