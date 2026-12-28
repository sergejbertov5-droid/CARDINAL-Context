-- better-auth admin/emailOTP plugin: required columns
-- Add columns
ALTER TABLE "User" ADD COLUMN "banned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "banReason" TEXT;
ALTER TABLE "User" ADD COLUMN "banExpires" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "role" TEXT;
ALTER TABLE "Session" ADD COLUMN "impersonatedBy" TEXT;
ALTER TABLE "Account" ADD COLUMN "scope" TEXT;
