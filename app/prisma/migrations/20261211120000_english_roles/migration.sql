-- Role values and the student link move to English.
ALTER TABLE "user" RENAME COLUMN "estudianteId" TO "studentId";

ALTER TABLE "user" ALTER COLUMN "role" SET DEFAULT 'STUDENT';

UPDATE "user" SET "role" = 'IES_OPERATOR' WHERE "role" = 'OPERADOR';
UPDATE "user" SET "role" = 'STUDENT' WHERE "role" = 'ESTUDIANTE';
