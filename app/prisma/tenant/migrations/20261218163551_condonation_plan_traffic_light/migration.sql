-- HU-15: semaphore of a condonation plan, set when the Secretariat evaluates
-- its activity report (COMPLETED = GREEN, PARTIAL = YELLOW, NOT_COMPLETED = RED).
CREATE TYPE "TrafficLight" AS ENUM ('GREEN', 'YELLOW', 'RED');

ALTER TABLE "condonation_plans" ADD COLUMN "traffic_light" "TrafficLight";

-- The semaphore and the result go together: one never exists without the other.
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_traffic_light_check" CHECK (
  ("status" = 'COMPLETED' AND "traffic_light" = 'GREEN')
  OR ("status" = 'PARTIAL' AND "traffic_light" = 'YELLOW')
  OR ("status" = 'NOT_COMPLETED' AND "traffic_light" = 'RED')
  OR ("status" NOT IN ('COMPLETED', 'PARTIAL', 'NOT_COMPLETED') AND "traffic_light" IS NULL)
);
