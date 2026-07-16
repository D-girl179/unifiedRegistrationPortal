import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type Profile = {
  id: string;
  full_name: string;
  matric_number: string;
  department: string;
  faculty: string;
  level: string;
  role: 'student' | 'staff';
  created_at: string;
  updated_at: string;
};

export type StaffProfile = {
  id: string;
  full_name: string;
  staff_id: string;
  email: string;
  department: string;
  faculty: string;
  title: string | null;
  created_at: string;
  updated_at: string;
};

export type Advisor = {
  id: string;
  student_id: string;
  staff_id: string;
  level: string;
  assigned_at: string;
  staff_profile?: StaffProfile;
};

export type ClearanceTask = {
  id: string;
  title: string;
  description: string | null;
  level: string;
  department: string | null;
  requires_document: boolean;
  staff_role: string;
  is_active: boolean;
  created_at: string;
};

export type ClearanceSubmission = {
  id: string;
  student_id: string;
  task_id: string;
  status: 'pending' | 'approved' | 'rejected';
  document_url: string | null;
  notes: string | null;
  staff_feedback: string | null;
  reviewed_by: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  task?: ClearanceTask;
};

export type FeeItem = {
  id: string;
  name: string;
  description: string | null;
  category: 'core' | 'faculty' | 'borrowed';
  department: string;
  faculty: string | null;
  amount: number;
  recipient_account: string;
  semester: string;
  is_active: boolean;
  staff_name: string | null;
  staff_email: string | null;
  created_at: string;
};

export type Payment = {
  id: string;
  user_id: string;
  reference: string;
  total_amount: number;
  status: 'pending' | 'success' | 'failed';
  provider: string;
  created_at: string;
};

export type PaymentSplit = {
  id: string;
  payment_id: string;
  fee_item_id: string;
  amount: number;
  recipient_account: string;
  status: string;
  created_at: string;
  fee_item?: FeeItem;
};

export type ReceiptNotification = {
  id: string;
  payment_id: string;
  fee_item_id: string;
  student_name: string;
  student_matric: string;
  staff_name: string;
  staff_email: string;
  fee_name: string;
  amount: number;
  status: 'delivered' | 'viewed' | 'acknowledged';
  viewed_at: string | null;
  acknowledged_at: string | null;
  created_at: string;
};

export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  user_id: string | null;
  created_at: string;
};
