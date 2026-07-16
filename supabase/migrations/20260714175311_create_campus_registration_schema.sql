/*
# Unified Campus Registration Ecosystem — Initial Schema

## Purpose
Creates the full data model for a centralized campus fee payment platform
(University of Calabar / UNICAL). Students authenticate, view a dynamically
generated checklist of required fees (core courses, faculty dues, borrowed
courses like GSS/EDC), pay through a single simulated checkout that splits
the transaction across department/faculty accounts, and receive downloadable
QR-verifiable clearance slips.

## New Tables
1. `profiles`
   - Extends auth.users. Stores the student's matriculation number, full name,
     department, faculty, and level. One row per authenticated user.
   - `id` uuid PK, FK to auth.users(id) ON DELETE CASCADE.
   - `full_name` text NOT NULL.
   - `matric_number` text NOT NULL UNIQUE.
   - `department` text NOT NULL.
   - `faculty` text NOT NULL.
   - `level` text NOT NULL.
   - `created_at` timestamptz DEFAULT now().
   - `updated_at` timestamptz DEFAULT now().

2. `fee_items`
   - Catalog of all possible fees the platform can charge, keyed by category
     (core, faculty, borrowed) and department so the dashboard can build a
     student-specific checklist.
   - `id` uuid PK DEFAULT gen_random_uuid().
   - `name` text NOT NULL.
   - `description` text.
   - `category` text NOT NULL — one of 'core', 'faculty', 'borrowed'.
   - `department` text NOT NULL — the department the fee belongs to ('ALL' for
     faculty-wide / general fees).
   - `faculty` text — the faculty the fee belongs to (for faculty dues).
   - `amount` numeric(12,2) NOT NULL.
   - `recipient_account` text NOT NULL — simulated destination account label.
   - `semester` text NOT NULL DEFAULT '2024/2025 — First Semester'.
   - `is_active` boolean DEFAULT true.
   - `created_at` timestamptz DEFAULT now().

3. `payments`
   - Master record for each one-click checkout transaction a student makes.
   - `id` uuid PK DEFAULT gen_random_uuid().
   - `user_id` uuid NOT NULL DEFAULT auth.uid() FK profiles(id).
   - `reference` text NOT NULL UNIQUE — transaction reference (e.g. UNR-…).
   - `total_amount` numeric(12,2) NOT NULL.
   - `status` text NOT NULL DEFAULT 'success' — 'pending' | 'success' | 'failed'.
   - `provider` text NOT NULL DEFAULT 'simulated'.
   - `created_at` timestamptz DEFAULT now().

4. `payment_splits`
   - Per-fee-item line items that make up a payment, showing how the single
     transaction was routed to each department/faculty account.
   - `id` uuid PK DEFAULT gen_random_uuid().
   - `payment_id` uuid NOT NULL FK payments(id) ON DELETE CASCADE.
   - `fee_item_id` uuid NOT NULL FK fee_items(id).
   - `amount` numeric(12,2) NOT NULL.
   - `recipient_account` text NOT NULL.
   - `status` text NOT NULL DEFAULT 'success'.
   - `created_at` timestamptz DEFAULT now().

5. `contact_messages`
   - Messages submitted via the support/contact form.
   - `id` uuid PK DEFAULT gen_random_uuid().
   - `name` text NOT NULL.
   - `email` text NOT NULL.
   - `subject` text NOT NULL.
   - `message` text NOT NULL.
   - `user_id` uuid — nullable; set if the submitter is signed in.
   - `created_at` timestamptz DEFAULT now().

## Security (RLS)
- `profiles`: owner-scoped CRUD (auth.uid() = id).
- `fee_items`: read-only for authenticated users (catalog data, shared).
- `payments`: owner-scoped CRUD (auth.uid() = user_id).
- `payment_splits`: owner-scoped via parent payment (auth.uid() = payments.user_id).
- `contact_messages`: insert open to anon + authenticated (anyone can submit);
  read restricted to authenticated owner (user_id = auth.uid()) so the submitter
  can see their own messages but not others'.

## Notes
- `user_id` columns default to `auth.uid()` so client inserts that omit the
  owner still satisfy INSERT WITH CHECK policies.
- All policies use `auth.uid()`, never `current_user`.
- Idempotent: uses IF NOT EXISTS and DROP POLICY IF EXISTS.
*/

-- profiles
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  matric_number text NOT NULL UNIQUE,
  department text NOT NULL,
  faculty text NOT NULL,
  level text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile" ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile" ON profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- fee_items
CREATE TABLE IF NOT EXISTS fee_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  category text NOT NULL CHECK (category IN ('core', 'faculty', 'borrowed')),
  department text NOT NULL,
  faculty text,
  amount numeric(12,2) NOT NULL,
  recipient_account text NOT NULL,
  semester text NOT NULL DEFAULT '2024/2025 — First Semester',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE fee_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_fee_items" ON fee_items;
CREATE POLICY "read_fee_items" ON fee_items FOR SELECT
  TO authenticated USING (true);

-- payments
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  reference text NOT NULL UNIQUE,
  total_amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'success',
  provider text NOT NULL DEFAULT 'simulated',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_payments" ON payments;
CREATE POLICY "select_own_payments" ON payments FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_payments" ON payments;
CREATE POLICY "insert_own_payments" ON payments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_payments" ON payments;
CREATE POLICY "update_own_payments" ON payments FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_payments" ON payments;
CREATE POLICY "delete_own_payments" ON payments FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- payment_splits
CREATE TABLE IF NOT EXISTS payment_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  fee_item_id uuid NOT NULL REFERENCES fee_items(id),
  amount numeric(12,2) NOT NULL,
  recipient_account text NOT NULL,
  status text NOT NULL DEFAULT 'success',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE payment_splits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_splits" ON payment_splits;
CREATE POLICY "select_own_splits" ON payment_splits FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM payments WHERE payments.id = payment_splits.payment_id AND payments.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "insert_own_splits" ON payment_splits;
CREATE POLICY "insert_own_splits" ON payment_splits FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM payments WHERE payments.id = payment_splits.payment_id AND payments.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "update_own_splits" ON payment_splits;
CREATE POLICY "update_own_splits" ON payment_splits FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM payments WHERE payments.id = payment_splits.payment_id AND payments.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM payments WHERE payments.id = payment_splits.payment_id AND payments.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_own_splits" ON payment_splits;
CREATE POLICY "delete_own_splits" ON payment_splits FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM payments WHERE payments.id = payment_splits.payment_id AND payments.user_id = auth.uid())
  );

-- contact_messages
CREATE TABLE IF NOT EXISTS contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "insert_contact_messages" ON contact_messages;
CREATE POLICY "insert_contact_messages" ON contact_messages FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "select_own_contact_messages" ON contact_messages;
CREATE POLICY "select_own_contact_messages" ON contact_messages FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_fee_items_department ON fee_items(department);
CREATE INDEX IF NOT EXISTS idx_fee_items_category ON fee_items(category);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_splits_payment_id ON payment_splits(payment_id);
CREATE INDEX IF NOT EXISTS idx_contact_messages_user_id ON contact_messages(user_id);
