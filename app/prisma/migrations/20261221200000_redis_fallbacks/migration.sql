-- Attempts of the sign-in limit while Redis is down.
CREATE TABLE "login_attempts" (
    "key" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);
CREATE INDEX "login_attempts_key_at_idx" ON "login_attempts"("key", "at");

-- Idempotency of the bulk import: PostgreSQL holds the guarantee.
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scope" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "response_code" INTEGER,
    "response" JSONB,
    "progress" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "idempotency_keys_status_check" CHECK ("status" IN ('PROCESSING', 'COMPLETED', 'FAILED'))
);
CREATE UNIQUE INDEX "idempotency_keys_scope_user_id_operation_key_key"
    ON "idempotency_keys"("scope", "user_id", "operation", "key");
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");
