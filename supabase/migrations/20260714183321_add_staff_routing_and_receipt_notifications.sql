/*
# Add Staff Routing & Receipt Notifications

## Purpose
Enables the platform to route each paid fee's receipt to the appropriate
administrator or lecturer responsible for that course/fee. After a successful
checkout, one notification row is created per fee item, addressed to the
staff member linked to that fee item. Staff can then view their assigned
receipts through an admin portal page.

## Changes

### 1. fee_items — new columns
- `staff_name` (text) — name of the lecturer or admin responsible for the fee.
- `staff_email` (text) — email address where the receipt notification is sent.

### 2. New table: `receipt_notifications`
Tracks per-fee-item receipt deliveries sent to staff after each payment.
- `id` uuid PK DEFAULT gen_random_uuid()
- `payment_id` uuid NOT NULL FK payments(id) ON DELETE CASCADE
- `fee_item_id` uuid NOT NULL FK fee_items(id)
- `student_name` text NOT NULL — denormalized snapshot of the student's name.
- `student_matric` text NOT NULL — denormalized matric number.
- `staff_name` text NOT NULL — denormalized staff name from fee_item.
- `staff_email` text NOT NULL — denormalized staff email from fee_item.
- `fee_name` text NOT NULL — denormalized fee item name.
- `amount` numeric(12,2) NOT NULL — denormalized amount.
- `status` text NOT NULL DEFAULT 'delivered' — 'delivered' | 'viewed' | 'acknowledged'.
- `viewed_at` timestamptz — set when staff first opens the notification.
- `acknowledged_at` timestamptz — set when staff confirms receipt.
- `created_at` timestamptz DEFAULT now()

Denormalization is intentional: even if a fee item or its staff assignment
changes later, the historical notification record stays accurate.

## Security (RLS)
- `receipt_notifications` SELECT: open to authenticated users so both the
  student (who can see what was sent on their behalf) and staff (who can see
  what was sent to them) can read.
- INSERT: authenticated only (created by the checkout flow). The student
  who owns the payment can insert notifications for their own payment splits.
- UPDATE: authenticated (staff updating status to 'viewed'/'acknowledged'
  where staff_email matches their auth email, or student updating their own).
- DELETE: owner-scoped via payment.

## Notes
- Uses IF NOT EXISTS / DROP POLICY IF EXISTS for idempotency.
- No data loss — only additive columns and a new table.
*/

-- Add staff columns to fee_items
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'fee_items' AND column_name = 'staff_name'
  ) THEN
    ALTER TABLE fee_items ADD COLUMN staff_name text;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'fee_items' AND column_name = 'staff_email'
  ) THEN
    ALTER TABLE fee_items ADD COLUMN staff_email text;
  END IF;
END $$;

-- receipt_notifications table
CREATE TABLE IF NOT EXISTS receipt_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  fee_item_id uuid NOT NULL REFERENCES fee_items(id),
  student_name text NOT NULL,
  student_matric text NOT NULL,
  staff_name text NOT NULL,
  staff_email text NOT NULL,
  fee_name text NOT NULL,
  amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'delivered',
  viewed_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE receipt_notifications ENABLE ROW LEVEL SECURITY;

-- SELECT: student sees their own (via payment ownership), staff sees theirs (by email)
DROP POLICY IF EXISTS "select_own_notifications" ON receipt_notifications;
CREATE POLICY "select_own_notifications" ON receipt_notifications FOR SELECT
  TO authenticated USING (
    auth.uid() IN (
      SELECT payments.user_id FROM payments WHERE payments.id = receipt_notifications.payment_id
    )
    OR staff_email = (
      SELECT email FROM auth.users WHERE auth.users.id = auth.uid()
    )
  );

-- INSERT: student creates notifications for their own payment
DROP POLICY IF EXISTS "insert_own_notifications" ON receipt_notifications;
CREATE POLICY "insert_own_notifications" ON receipt_notifications FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() IN (
      SELECT payments.user_id FROM payments WHERE payments.id = receipt_notifications.payment_id
    )
  );

-- UPDATE: staff can update status where email matches; student can update their own
DROP POLICY IF EXISTS "update_own_notifications" ON receipt_notifications;
CREATE POLICY "update_own_notifications" ON receipt_notifications FOR UPDATE
  TO authenticated
  USING (
    auth.uid() IN (
      SELECT payments.user_id FROM payments WHERE payments.id = receipt_notifications.payment_id
    )
    OR staff_email = (
      SELECT email FROM auth.users WHERE auth.users.id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() IN (
      SELECT payments.user_id FROM payments WHERE payments.id = receipt_notifications.payment_id
    )
    OR staff_email = (
      SELECT email FROM auth.users WHERE auth.users.id = auth.uid()
    )
  );

-- DELETE: owner-scoped via payment
DROP POLICY IF EXISTS "delete_own_notifications" ON receipt_notifications;
CREATE POLICY "delete_own_notifications" ON receipt_notifications FOR DELETE
  TO authenticated USING (
    auth.uid() IN (
      SELECT payments.user_id FROM payments WHERE payments.id = receipt_notifications.payment_id
    )
  );

-- Indexes
CREATE INDEX IF NOT EXISTS idx_receipt_notifications_payment_id ON receipt_notifications(payment_id);
CREATE INDEX IF NOT EXISTS idx_receipt_notifications_staff_email ON receipt_notifications(staff_email);
