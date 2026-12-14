ALTER TABLE "period_ies_configs"
  ADD COLUMN "closure_requested_at" timestamptz(3),
  ADD COLUMN "closure_requested_by_id" text,
  ADD COLUMN "closure_request_reason" text;

ALTER TABLE "period_ies_configs"
  ADD CONSTRAINT "period_ies_configs_closure_requested_by_id_fkey"
    FOREIGN KEY ("closure_requested_by_id") REFERENCES "user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID,
  ADD CONSTRAINT "period_ies_configs_closure_request_pair_check"
    CHECK (("closure_requested_at" IS NULL) = ("closure_requested_by_id" IS NULL)) NOT VALID;
