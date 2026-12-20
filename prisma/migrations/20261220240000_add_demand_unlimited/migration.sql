-- Additive only: "أطالب بالإنترنت غير محدود" is its own answer, not a variant of another problem.
ALTER TYPE "Problem" ADD VALUE IF NOT EXISTS 'DEMAND_UNLIMITED';
