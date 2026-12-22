-- Preserve historic calendars and permit status changes on them.
ALTER TABLE "academic_periods" DROP CONSTRAINT "academic_periods_grade_deadline_check";
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_grade_deadline_check"
  CHECK ("grade_deadline" > "start_date") NOT VALID;

CREATE FUNCTION check_period_deadline() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.grade_deadline <= NEW.end_date THEN
    RAISE EXCEPTION 'grade_deadline must be after end_date' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER period_deadline_check BEFORE INSERT OR UPDATE OF end_date, grade_deadline
ON academic_periods FOR EACH ROW EXECUTE FUNCTION check_period_deadline();
