/*
# Add payment verification columns

## Purpose
Supports server-side payment verification by the verify-payment edge function.
Currently payments are inserted client-side after the Paystack popup with no
server verification. This migration adds columns to track verification status
and the Paystack transaction ID.

## Changes

### payments table — new columns
- `paystack_transaction_id` (text) — the Paystack transaction ID returned by the
  Paystack API after verification. Nullable because legacy rows won't have it.
- `verified_at` (timestamptz) — when the edge function verified this payment
  against the Paystack API. Nullable for the same reason.

### payments table — status constraint
The existing `status` column already accepts arbitrary text. No constraint
change needed — the edge function will insert rows with status 'pending' before
Paystack verification, then update to 'success' after verification succeeds.

## Security
No RLS policy changes. Existing policies already allow authenticated users to
insert/update their own payments.

## Notes
- Uses DO $$ ... END $$ for idempotent column additions.
- No data loss — purely additive.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'payments' AND column_name = 'paystack_transaction_id'
  ) THEN
    ALTER TABLE payments ADD COLUMN paystack_transaction_id text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'payments' AND column_name = 'verified_at'
  ) THEN
    ALTER TABLE payments ADD COLUMN verified_at timestamptz;
  END IF;
END $$;
