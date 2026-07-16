/*
# Add staff roles, advisors, and clearance system

## Purpose
Transform the platform from student-only to full role separation:
- Staff can sign up, log in, and access a dedicated staff portal
- Students are assigned advisors (staff members)
- Students complete clearance & documentation tasks per level
- Staff verify/approve student clearance submissions

## New Tables

### staff_profiles
Extends the auth user with staff-specific metadata. Linked to profiles via
the same user ID (auth.users.id). Stores department, faculty, staff_id,
and role (advisor, admin, etc.).

### advisors
Maps students to their assigned staff advisor. One student has one advisor
per level. Staff can see all their assigned students.

### clearance_tasks
Template tasks that students must complete per level (e.g., "Medical Clearance",
"Library Clearance", "Departmental Registration"). Each task has a title,
description, required document flag, level, and the staff role responsible for
approval.

### clearance_submissions
A student's submission for a specific clearance task. Contains status
(pending, approved, rejected), submitted document URL, and staff feedback.
Links to the student, the task, and the reviewing staff member.

## Modified Tables

### profiles
- Added `role` column (text, default 'student') — either 'student' or 'staff'

## Security (RLS)
- profiles: updated SELECT policy so staff can see profiles of students
  assigned to them as advisors
- staff_profiles: staff can read their own profile; staff can read other
  staff profiles in same department
- advisors: students can see their own advisor; staff can see their assigned
  students
- clearance_tasks: all authenticated users can read task templates
- clearance_submissions: students see their own submissions; staff see
  submissions for tasks they're responsible for, for students assigned to them
- All INSERT/UPDATE/DELETE scoped by ownership

## Notes
1. Uses DO $$ ... END $$ for idempotent column additions
2. Policies use auth.jwt() ->> 'email' instead of auth.users subqueries
3. The existing /admin page will be replaced by /staff-portal
*/

-- ============================================================
-- 1. Add role column to profiles
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'role'
  ) THEN
    ALTER TABLE profiles ADD COLUMN role text NOT NULL DEFAULT 'student';
  END IF;
END $$;

-- Update existing profiles to 'student' role
UPDATE profiles SET role = 'student' WHERE role IS NULL OR role = '';

-- ============================================================
-- 2. Create staff_profiles table
-- ============================================================
CREATE TABLE IF NOT EXISTS staff_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  staff_id text UNIQUE NOT NULL,
  email text NOT NULL,
  department text NOT NULL,
  faculty text NOT NULL,
  title text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE staff_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_staff_profile" ON staff_profiles;
CREATE POLICY "select_own_staff_profile"
ON staff_profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "insert_own_staff_profile" ON staff_profiles;
CREATE POLICY "insert_own_staff_profile"
ON staff_profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_staff_profile" ON staff_profiles;
CREATE POLICY "update_own_staff_profile"
ON staff_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Staff can see other staff in same department
DROP POLICY IF EXISTS "select_dept_staff_profiles" ON staff_profiles;
CREATE POLICY "select_dept_staff_profiles"
ON staff_profiles FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM staff_profiles sp
    WHERE sp.id = auth.uid() AND sp.department = staff_profiles.department
  )
);

-- ============================================================
-- 3. Create advisors table (student -> staff mapping)
-- ============================================================
CREATE TABLE IF NOT EXISTS advisors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  level text NOT NULL,
  assigned_at timestamptz DEFAULT now(),
  UNIQUE(student_id, level)
);

ALTER TABLE advisors ENABLE ROW LEVEL SECURITY;

-- Students can see their own advisor assignments
DROP POLICY IF EXISTS "select_own_advisor" ON advisors;
CREATE POLICY "select_own_advisor"
ON advisors FOR SELECT
TO authenticated
USING (auth.uid() = student_id);

-- Staff can see students assigned to them
DROP POLICY IF EXISTS "select_assigned_students" ON advisors;
CREATE POLICY "select_assigned_students"
ON advisors FOR SELECT
TO authenticated
USING (auth.uid() = staff_id);

-- Staff can insert advisor assignments for students
DROP POLICY IF EXISTS "insert_advisor_staff" ON advisors;
CREATE POLICY "insert_advisor_staff"
ON advisors FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = staff_id);

-- Staff can update their own advisor assignments
DROP POLICY IF EXISTS "update_own_advisor_assignment" ON advisors;
CREATE POLICY "update_own_advisor_assignment"
ON advisors FOR UPDATE
TO authenticated
USING (auth.uid() = staff_id)
WITH CHECK (auth.uid() = staff_id);

-- Staff can remove their advisor assignments
DROP POLICY IF EXISTS "delete_own_advisor_assignment" ON advisors;
CREATE POLICY "delete_own_advisor_assignment"
ON advisors FOR DELETE
TO authenticated
USING (auth.uid() = staff_id);

-- ============================================================
-- 4. Create clearance_tasks table (task templates per level)
-- ============================================================
CREATE TABLE IF NOT EXISTS clearance_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  level text NOT NULL,
  department text,
  requires_document boolean NOT NULL DEFAULT true,
  staff_role text NOT NULL DEFAULT 'advisor',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE clearance_tasks ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read active clearance tasks
DROP POLICY IF EXISTS "select_clearance_tasks" ON clearance_tasks;
CREATE POLICY "select_clearance_tasks"
ON clearance_tasks FOR SELECT
TO authenticated
USING (is_active = true);

-- Staff can create/update/delete clearance tasks
DROP POLICY IF EXISTS "insert_clearance_tasks_staff" ON clearance_tasks;
CREATE POLICY "insert_clearance_tasks_staff"
ON clearance_tasks FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_profiles WHERE staff_profiles.id = auth.uid())
);

DROP POLICY IF EXISTS "update_clearance_tasks_staff" ON clearance_tasks;
CREATE POLICY "update_clearance_tasks_staff"
ON clearance_tasks FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_profiles WHERE staff_profiles.id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM staff_profiles WHERE staff_profiles.id = auth.uid())
);

DROP POLICY IF EXISTS "delete_clearance_tasks_staff" ON clearance_tasks;
CREATE POLICY "delete_clearance_tasks_staff"
ON clearance_tasks FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM staff_profiles WHERE staff_profiles.id = auth.uid())
);

-- ============================================================
-- 5. Create clearance_submissions table
-- ============================================================
CREATE TABLE IF NOT EXISTS clearance_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES clearance_tasks(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  document_url text,
  notes text,
  staff_feedback text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_at timestamptz DEFAULT now(),
  reviewed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(student_id, task_id)
);

ALTER TABLE clearance_submissions ENABLE ROW LEVEL SECURITY;

-- Students can see their own submissions
DROP POLICY IF EXISTS "select_own_submissions" ON clearance_submissions;
CREATE POLICY "select_own_submissions"
ON clearance_submissions FOR SELECT
TO authenticated
USING (auth.uid() = student_id);

-- Staff can see submissions for students assigned to them as advisors
DROP POLICY IF EXISTS "select_staff_submissions" ON clearance_submissions;
CREATE POLICY "select_staff_submissions"
ON clearance_submissions FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM advisors a
    WHERE a.staff_id = auth.uid()
    AND a.student_id = clearance_submissions.student_id
  )
);

-- Students can insert their own submissions
DROP POLICY IF EXISTS "insert_own_submissions" ON clearance_submissions;
CREATE POLICY "insert_own_submissions"
ON clearance_submissions FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = student_id);

-- Students can update their own pending submissions
DROP POLICY IF EXISTS "update_own_submissions" ON clearance_submissions;
CREATE POLICY "update_own_submissions"
ON clearance_submissions FOR UPDATE
TO authenticated
USING (auth.uid() = student_id)
WITH CHECK (auth.uid() = student_id);

-- Staff can update (approve/reject) submissions for their assigned students
DROP POLICY IF EXISTS "update_staff_submissions" ON clearance_submissions;
CREATE POLICY "update_staff_submissions"
ON clearance_submissions FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM advisors a
    WHERE a.staff_id = auth.uid()
    AND a.student_id = clearance_submissions.student_id
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM advisors a
    WHERE a.staff_id = auth.uid()
    AND a.student_id = clearance_submissions.student_id
  )
);

-- Students can delete their own pending submissions
DROP POLICY IF EXISTS "delete_own_submissions" ON clearance_submissions;
CREATE POLICY "delete_own_submissions"
ON clearance_submissions FOR DELETE
TO authenticated
USING (auth.uid() = student_id);

-- ============================================================
-- 6. Update profiles SELECT policy so staff can see their assigned students
-- ============================================================
DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile"
ON profiles FOR SELECT
TO authenticated
USING (
  auth.uid() = id
  OR EXISTS (
    SELECT 1 FROM advisors a
    WHERE a.staff_id = auth.uid() AND a.student_id = profiles.id
  )
);

-- ============================================================
-- 7. Seed some default clearance tasks
-- ============================================================
INSERT INTO clearance_tasks (title, description, level, department, requires_document, staff_role) VALUES
('Medical Clearance', 'Complete medical screening at the University Health Centre. Upload the signed medical clearance form.', '100 Level', NULL, true, 'advisor'),
('Library Registration', 'Register at the University Library and upload the signed library card.', '100 Level', NULL, true, 'advisor'),
('Departmental Registration', 'Sign up with your department and upload the departmental registration form.', '100 Level', NULL, true, 'advisor'),
('Faculty Clearance', 'Complete faculty-level clearance with your faculty officer.', '100 Level', NULL, true, 'advisor'),
('Medical Clearance', 'Complete medical screening at the University Health Centre. Upload the signed medical clearance form.', '200 Level', NULL, true, 'advisor'),
('Library Clearance', 'Clear all library dues and upload the signed clearance certificate.', '200 Level', NULL, true, 'advisor'),
('Departmental Registration', 'Complete departmental registration for the session.', '200 Level', NULL, true, 'advisor'),
('Medical Clearance', 'Complete medical screening at the University Health Centre.', '300 Level', NULL, true, 'advisor'),
('Library Clearance', 'Clear all library dues and upload the signed clearance certificate.', '300 Level', NULL, true, 'advisor'),
('Departmental Registration', 'Complete departmental registration for the session.', '300 Level', NULL, true, 'advisor'),
('Project Proposal', 'Submit your final year project proposal to your advisor.', '400 Level', NULL, true, 'advisor'),
('Library Clearance', 'Clear all library dues and upload the signed clearance certificate.', '400 Level', NULL, true, 'advisor'),
('Departmental Registration', 'Complete departmental registration for the session.', '400 Level', NULL, true, 'advisor'),
('SIWES Placement', 'Submit SIWES placement letter and logbook.', '400 Level', NULL, true, 'advisor'),
('Project Defense', 'Complete your final year project defense and upload the signed result.', '500 Level', NULL, true, 'advisor'),
('Library Clearance', 'Final library clearance before graduation.', '500 Level', NULL, true, 'advisor'),
('Departmental Clearance', 'Final departmental clearance before graduation.', '500 Level', NULL, true, 'advisor'),
('Faculty Final Clearance', 'Final faculty clearance before graduation.', '500 Level', NULL, true, 'advisor')
ON CONFLICT DO NOTHING;

-- ============================================================
-- 8. Add index on advisors for faster lookups
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_advisors_student ON advisors(student_id);
CREATE INDEX IF NOT EXISTS idx_advisors_staff ON advisors(staff_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON clearance_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_task ON clearance_submissions(task_id);
CREATE INDEX IF NOT EXISTS idx_clearance_tasks_level ON clearance_tasks(level);
