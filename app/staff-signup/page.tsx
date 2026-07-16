'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Briefcase, Loader2, AlertCircle } from 'lucide-react';

const departments = [
  'Computer Science', 'Mathematics', 'Physics', 'Chemistry', 'Biology',
  'Geology', 'Statistics', 'English', 'History', 'Economics',
  'Political Science', 'Sociology', 'Law', 'Medicine', 'Nursing',
];

const faculties = ['Science', 'Arts', 'Education', 'Social Sciences', 'Engineering', 'Management Sciences', 'Medical Sciences', 'Agriculture'];

const staffTitles = ['Lecturer II', 'Lecturer I', 'Senior Lecturer', 'Associate Professor', 'Professor', 'Graduate Assistant', 'Faculty Officer', 'Departmental Advisor'];

export default function StaffSignupPage() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    staffId: '',
    email: '',
    password: '',
    department: '',
    faculty: '',
    title: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { supabase } = await import('@/lib/supabase/client');

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      // Insert into profiles with role 'staff'
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        full_name: form.fullName,
        matric_number: form.staffId,
        department: form.department,
        faculty: form.faculty,
        level: 'Staff',
        role: 'staff',
      });

      if (profileError) {
        setError('Account created but profile setup failed: ' + profileError.message);
        setLoading(false);
        return;
      }

      // Insert into staff_profiles
      const { error: staffError } = await supabase.from('staff_profiles').insert({
        id: data.user.id,
        full_name: form.fullName,
        staff_id: form.staffId,
        email: form.email,
        department: form.department,
        faculty: form.faculty,
        title: form.title || null,
      });

      if (staffError) {
        setError('Account created but staff profile setup failed: ' + staffError.message);
        setLoading(false);
        return;
      }

      await refreshProfile();
      router.push('/staff-portal');
    }
  };

  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg animate-slide-up">
        <Card className="shadow-lg border-border/60">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <Briefcase className="h-7 w-7" />
            </div>
            <CardTitle className="text-2xl font-bold font-display">Staff Registration</CardTitle>
            <CardDescription>Create a staff account to manage student clearances and receipts</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  placeholder="Dr. John Doe"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  required
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="staffId">Staff ID</Label>
                  <Input
                    id="staffId"
                    placeholder="e.g. UNI/STAFF/001"
                    value={form.staffId}
                    onChange={(e) => setForm({ ...form, staffId: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@unical.edu.ng"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  minLength={6}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="department">Department</Label>
                  <Select
                    value={form.department}
                    onValueChange={(v) => setForm({ ...form, department: v })}
                  >
                    <SelectTrigger id="department">
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="faculty">Faculty</Label>
                  <Select
                    value={form.faculty}
                    onValueChange={(v) => setForm({ ...form, faculty: v })}
                  >
                    <SelectTrigger id="faculty">
                      <SelectValue placeholder="Select faculty" />
                    </SelectTrigger>
                    <SelectContent>
                      {faculties.map((f) => (
                        <SelectItem key={f} value={f}>{f}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">Title / Position</Label>
                <Select
                  value={form.title}
                  onValueChange={(v) => setForm({ ...form, title: v })}
                >
                  <SelectTrigger id="title">
                    <SelectValue placeholder="Select your position" />
                  </SelectTrigger>
                  <SelectContent>
                    {staffTitles.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating staff account...
                  </>
                ) : (
                  'Create Staff Account'
                )}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="justify-center flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
            <p className="text-sm text-muted-foreground">
              Are you a student?{' '}
              <Link href="/signup" className="font-semibold text-primary hover:underline">
                Student sign up
              </Link>
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
