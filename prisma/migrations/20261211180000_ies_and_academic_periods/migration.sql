-- CreateEnum
CREATE TYPE "IesStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('SCHEDULED', 'OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "ies" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "tax_id" VARCHAR(30) NOT NULL,
    "contact_info" JSONB,
    "status" "IesStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_periods" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "start_date" TIMESTAMPTZ(3) NOT NULL,
    "end_date" TIMESTAMPTZ(3) NOT NULL,
    "grade_deadline" TIMESTAMPTZ(3) NOT NULL,
    "grade_cutoff_windows" JSONB NOT NULL DEFAULT '[]',
    "self_report_windows" JSONB NOT NULL DEFAULT '[]',
    "status" "PeriodStatus" NOT NULL DEFAULT 'SCHEDULED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "period_ies_configs" (
    "id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "ies_id" TEXT NOT NULL,
    "extended_deadline" TIMESTAMPTZ(3),
    "extension_reason" TEXT,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "closed_at" TIMESTAMPTZ(3),
    "closing_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "period_ies_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ies_tax_id_key" ON "ies"("tax_id");

-- CreateIndex
CREATE INDEX "ies_name_idx" ON "ies"("name");

-- CreateIndex
CREATE UNIQUE INDEX "academic_periods_code_key" ON "academic_periods"("code");

-- CreateIndex
CREATE INDEX "academic_periods_status_idx" ON "academic_periods"("status");

-- CreateIndex
CREATE INDEX "academic_periods_start_date_idx" ON "academic_periods"("start_date");

-- CreateIndex
CREATE INDEX "period_ies_configs_ies_id_idx" ON "period_ies_configs"("ies_id");

-- CreateIndex
CREATE UNIQUE INDEX "period_ies_configs_period_id_ies_id_key" ON "period_ies_configs"("period_id", "ies_id");

-- AddForeignKey
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "academic_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_ies_id_fkey" FOREIGN KEY ("ies_id") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

