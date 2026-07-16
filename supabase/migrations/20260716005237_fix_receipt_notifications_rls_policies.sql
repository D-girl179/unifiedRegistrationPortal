/*
# Fix receipt_notifications RLS policies — auth.users permission denied

## Problem
The SELECT and UPDATE policies on `receipt_notifications` use a subquery:
  staff_email = (SELECT users.email FROM auth.users WHERE users.id = auth.uid())
The `authenticated` role does not have SELECT permission on `auth.users`,
causing a 403 "permission denied for table users" error on the admin page.

## Fix
Replace the `auth.users` subquery with `auth.jwt() ->> 'email'`, which reads
the email directly from the JWT claims without needing table access.

## Changes
- Drop and recreate `select_own_notifications` policy
- Drop and recreate `update_own_notifications` policy
- INSERT and DELETE policies are unchanged (they don't reference auth.users)

## Security
The new policies maintain the same access control:
- Students can SELECT/INSERT/UPDATE/DELETE notifications for their own payments
- Staff can SELECT/UPDATE notifications where staff_email matches their JWT email
*/

DROP POLICY IF EXISTS "select_own_notifications" ON receipt_notifications;
CREATE POLICY "select_own_notifications"
ON receipt_notifications FOR SELECT
TO authenticated
USING (
  auth.uid() IN (
    SELECT payments.user_id FROM payments
    WHERE payments.id = receipt_notifications.payment_id
  )
  OR staff_email = auth.jwt() ->> 'email'
);

DROP POLICY IF EXISTS "update_own_notifications" ON receipt_notifications;
CREATE POLICY "update_own_notifications"
ON receipt_notifications FOR UPDATE
TO authenticated
USING (
  auth.uid() IN (
    SELECT payments.user_id FROM payments
    WHERE payments.id = receipt_notifications.payment_id
  )
  OR staff_email = auth.jwt() ->> 'email'
)
WITH CHECK (
  auth.uid() IN (
    SELECT payments.user_id FROM payments
    WHERE payments.id = receipt_notifications.payment_id
  )
  OR staff_email = auth.jwt() ->> 'email'
);
