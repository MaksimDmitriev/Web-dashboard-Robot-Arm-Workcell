-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('Android', 'iOS');

-- CreateEnum
CREATE TYPE "BuildType" AS ENUM ('debug', 'release');

-- CreateTable
CREATE TABLE "crashes" (
    "client_report_id" UUID NOT NULL,
    "platform" "Platform" NOT NULL,
    "app_id" VARCHAR(255) NOT NULL,
    "app_version" VARCHAR(50) NOT NULL,
    "build_type" "BuildType" NOT NULL,
    "device_model" VARCHAR(100) NOT NULL,
    "os_version" VARCHAR(50) NOT NULL,
    "thread" VARCHAR(255) NOT NULL,
    "stack_trace" VARCHAR(5000) NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "crashes_pkey" PRIMARY KEY ("client_report_id")
);

-- CreateTable
CREATE TABLE "commands" (
    "client_event_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "event" VARCHAR(255) NOT NULL,

    CONSTRAINT "commands_pkey" PRIMARY KEY ("client_event_id")
);

-- CreateIndex
CREATE INDEX "crashes_occurred_at_idx" ON "crashes"("occurred_at" DESC);

-- CreateIndex
CREATE INDEX "commands_occurred_at_idx" ON "commands"("occurred_at" DESC);
