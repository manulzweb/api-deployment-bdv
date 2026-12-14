-- HU-21: user status and integrity rules for role and scope.
ALTER TABLE "user" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';

-- NOT VALID: enforced on every new or changed row without scanning old ones.
ALTER TABLE "user" ADD CONSTRAINT "user_status_check"
  CHECK ("status" IN ('ACTIVE', 'INACTIVE')) NOT VALID;

ALTER TABLE "user" ADD CONSTRAINT "user_role_check"
  CHECK ("role" IN ('ADMIN', 'SUPERVISOR', 'IES_OPERATOR', 'STUDENT')) NOT VALID;

-- Secretariat roles have no scope, an operator needs its IES and a student its record.
ALTER TABLE "user" ADD CONSTRAINT "user_role_scope_check" CHECK (
  ("role" IN ('ADMIN', 'SUPERVISOR') AND "iesId" IS NULL AND "studentId" IS NULL)
  OR ("role" = 'IES_OPERATOR' AND "iesId" IS NOT NULL AND "studentId" IS NULL)
  OR ("role" = 'STUDENT' AND "studentId" IS NOT NULL)
) NOT VALID;
