-- The tech lead allows no Excel evidence. PostgreSQL cannot drop a value of an
-- enum, so the type is created again. It fails if an EXCEL row exists.
ALTER TYPE "FileFormat" RENAME TO "FileFormat_old";
CREATE TYPE "FileFormat" AS ENUM ('PDF', 'WORD', 'JPG', 'PNG');
ALTER TABLE "evidences"
  ALTER COLUMN "file_format" TYPE "FileFormat"
  USING ("file_format"::text::"FileFormat");
DROP TYPE "FileFormat_old";
