-- Additive only: existing rows and the retired THROTTLED_SPEED value stay valid.
ALTER TYPE "Problem" ADD VALUE IF NOT EXISTS 'UNFAIR_PRICING';
