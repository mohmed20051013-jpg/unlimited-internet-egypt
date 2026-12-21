-- Multi-select problems: one participation can carry several problems.
-- The old single column is copied into the new array before it is dropped, so no answer is lost.

ALTER TYPE "Problem" ADD VALUE IF NOT EXISTS 'LANDLINE_BILL';

ALTER TABLE "votes" ADD COLUMN "problems" "Problem"[] NOT NULL DEFAULT ARRAY[]::"Problem"[];

UPDATE "votes" SET "problems" = ARRAY["problem"] WHERE cardinality("problems") = 0;

ALTER TABLE "votes" ALTER COLUMN "problems" DROP DEFAULT;

-- The immutability guard must point at the new column before the old one disappears.
CREATE OR REPLACE FUNCTION votes_answers_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW.serial IS DISTINCT FROM OLD.serial
     OR NEW.governorate_id IS DISTINCT FROM OLD.governorate_id
     OR NEW.category_id IS DISTINCT FROM OLD.category_id
     OR NEW.problems IS DISTINCT FROM OLD.problems
     OR NEW.renewals IS DISTINCT FROM OLD.renewals
     OR NEW.stance IS DISTINCT FROM OLD.stance
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'vote answers and serial are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE "votes" DROP COLUMN "problem";
