'use client';

import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { ProtectedRoute } from '@/components/protected-route';
import { supabase, ReceiptNotification, Profile, ClearanceSubmission, ClearanceTask } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Mail, CheckCircle2, Clock, Eye, Loader2, Bell, User, FileText,
  AlertCircle, Briefcase, ClipboardCheck, Users, Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Tab = 'receipts' | 'students' | 'clearance';

function StaffPortalContent() {
  const { user, staffProfile } = useAuth();
  const [tab, setTab] = useState<Tab>('receipts');
  const [notifications, setNotifications] = useState<ReceiptNotification[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [submissions, setSubmissions] = useState<(ClearanceSubmission & { task?: ClearanceTask; student?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<'all' | 'delivered' | 'viewed' | 'acknowledged'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!user) return;

    const loadData = async () => {
      setLoading(true);
      setError(null);

      const [notifResult, advisorResult, subResult] = await Promise.all([
        supabase
          .from('receipt_notifications')
          .select('*')
          .eq('staff_email', user.email!)
          .order('created_at', { ascending: false }),
        supabase
          .from('advisors')
          .select('student_id, student:profiles(*)')
          .eq('staff_id', user.id),
        supabase
          .from('clearance_submissions')
          .select('*, task:clearance_tasks(*)')
          .order('submitted_at', { ascending: false }),
      ]);

      if (notifResult.error) setError(notifResult.error.message);
      else setNotifications(notifResult.data as ReceiptNotification[]);

      const studentList = (advisorResult.data ?? [])
        .map((a: any) => a.student as Profile)
        .filter(Boolean);
      setStudents(studentList);

      // Only show submissions for students assigned to this staff
      const studentIds = new Set(studentList.map((s) => s.id));
      const allSubs = (subResult.data ?? []) as any[];
      const filteredSubs = allSubs.filter((s) => studentIds.has(s.student_id));
      setSubmissions(filteredSubs);

      setLoading(false);
    };

    loadData();

    const channel = supabase
      .channel('staff_portal_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'receipt_notifications' }, () => loadData())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'clearance_submissions' }, () => loadData())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'clearance_submissions' }, () => loadData())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const markViewed = async (id: string) => {
    const { error } = await supabase
      .from('receipt_notifications')
      .update({ status: 'viewed', viewed_at: new Date().toISOString() })
      .eq('id', id)
      .in('status', ['delivered']);
    if (!error) {
      setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, status: 'viewed', viewed_at: new Date().toISOString() } : n));
    }
  };

  const markAcknowledged = async (id: string) => {
    const { error } = await supabase
      .from('receipt_notifications')
      .update({ status: 'acknowledged', acknowledged_at: new Date().toISOString() })
      .eq('id', id);
    if (!error) {
      setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, status: 'acknowledged', acknowledged_at: new Date().toISOString() } : n));
    }
  };

  const reviewSubmission = async (id: string, status: 'approved' | 'rejected', feedback: string) => {
    const { error } = await supabase
      .from('clearance_submissions')
      .update({
        status,
        staff_feedback: feedback || null,
        reviewed_by: user!.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (!error) {
      setSubmissions((prev) => prev.map((s) => s.id === id ? { ...s, status, staff_feedback: feedback, reviewed_at: new Date().toISOString() } : s));
    }
  };

  const filteredNotifs = notifFilter === 'all' ? notifications : notifications.filter((n) => n.status === notifFilter);
  const filteredStudents = useMemo(() => {
    if (!searchQuery) return students;
    const q = searchQuery.toLowerCase();
    return students.filter((s) =>
      s.full_name?.toLowerCase().includes(q) ||
      s.matric_number?.toLowerCase().includes(q) ||
      s.department?.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const notifStats = {
    total: notifications.length,
    delivered: notifications.filter((n) => n.status === 'delivered').length,
    viewed: notifications.filter((n) => n.status === 'viewed').length,
    acknowledged: notifications.filter((n) => n.status === 'acknowledged').length,
  };

  const subStats = {
    total: submissions.length,
    pending: submissions.filter((s) => s.status === 'pending').length,
    approved: submissions.filter((s) => s.status === 'approved').length,
    rejected: submissions.filter((s) => s.status === 'rejected').length,
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 lg:px-6 py-8 space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      {/* Header */}
      <div className="mb-8 animate-fade-in">
        <div className="flex items-center gap-2">
          <Briefcase className="h-6 w-6 text-primary" />
          <h1 className="text-3xl font-bold font-display">Staff Portal</h1>
        </div>
        <p className="text-muted-foreground mt-1">
          Welcome, {staffProfile?.full_name ?? user?.email}. Manage receipts, students, and clearance approvals.
        </p>
        {staffProfile && (
          <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" /> {staffProfile.title ?? 'Staff'}</span>
            <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {staffProfile.staff_id}</span>
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {staffProfile.department}</span>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-slide-up">
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" /><span className="text-2xl font-bold">{notifStats.total}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Total Receipts</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-warning" /><span className="text-2xl font-bold">{notifStats.delivered}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Pending Receipts</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2"><Users className="h-5 w-5 text-blue-500" /><span className="text-2xl font-bold">{students.length}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Assigned Students</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-success" /><span className="text-2xl font-bold">{subStats.pending}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Pending Clearances</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-border">
        {([
          { key: 'receipts' as Tab, label: 'Receipts', icon: Bell },
          { key: 'students' as Tab, label: 'My Students', icon: Users },
          { key: 'clearance' as Tab, label: 'Clearance Approvals', icon: ClipboardCheck },
        ]).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px',
                tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.key === 'receipts' && notifStats.delivered > 0 && (
                <Badge variant="secondary" className="text-xs">{notifStats.delivered}</Badge>
              )}
              {t.key === 'clearance' && subStats.pending > 0 && (
                <Badge variant="secondary" className="text-xs">{subStats.pending}</Badge>
              )}
            </button>
          );
        })}
      </div>

      {/* Receipts Tab */}
      {tab === 'receipts' && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex gap-2">
            {(['all', 'delivered', 'viewed', 'acknowledged'] as const).map((f) => (
              <Button key={f} variant={notifFilter === f ? 'default' : 'outline'} size="sm" onClick={() => setNotifFilter(f)} className="capitalize">
                {f}
              </Button>
            ))}
          </div>
          {error ? (
            <Card className="border-destructive/30">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-5 w-5" /><span>{error}</span></div>
              </CardContent>
            </Card>
          ) : filteredNotifs.length === 0 ? (
            <Card className="border-border/60">
              <CardContent className="pt-12 pb-12 text-center">
                <Mail className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
                <h3 className="text-lg font-semibold">No Receipts</h3>
                <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
                  {notifications.length === 0 ? 'When students pay for fees assigned to you, their receipts will appear here.' : 'No receipts match this filter.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredNotifs.map((notif, i) => (
                <Card key={notif.id} className="border-border/60 shadow-sm hover:shadow-md transition-shadow animate-slide-up" style={{ animationDelay: `${i * 0.04}s` }}>
                  <CardContent className="pt-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">{notif.fee_name}</span>
                          <StatusBadge status={notif.status} />
                        </div>
                        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" />{notif.student_name}</span>
                          <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />{notif.student_matric}</span>
                          <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{new Date(notif.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="text-xl font-bold text-primary">₦{notif.amount.toLocaleString()}</span>
                        <div className="flex gap-2">
                          {notif.status === 'delivered' && (
                            <Button size="sm" variant="outline" onClick={() => markViewed(notif.id)}><Eye className="mr-1.5 h-3.5 w-3.5" />Mark Viewed</Button>
                          )}
                          {notif.status !== 'acknowledged' && (
                            <Button size="sm" onClick={() => markAcknowledged(notif.id)}><CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />Acknowledge</Button>
                          )}
                        </div>
                      </div>
                    </div>
                    {notif.status === 'acknowledged' && notif.acknowledged_at && (
                      <>
                        <Separator className="my-3" />
                        <p className="text-xs text-success flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Acknowledged on {new Date(notif.acknowledged_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Students Tab */}
      {tab === 'students' && (
        <div className="space-y-4 animate-fade-in">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by name, matric, or department..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
          </div>
          {filteredStudents.length === 0 ? (
            <Card className="border-border/60">
              <CardContent className="pt-12 pb-12 text-center">
                <Users className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
                <h3 className="text-lg font-semibold">No Assigned Students</h3>
                <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
                  Students assigned to you as an advisor will appear here. Use the clearance tab to assign students.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStudents.map((student, i) => (
                <Card key={student.id} className="border-border/60 shadow-sm hover:shadow-md transition-shadow animate-slide-up" style={{ animationDelay: `${i * 0.05}s` }}>
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">
                        {student.full_name?.charAt(0) ?? '?'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{student.full_name}</p>
                        <p className="text-xs text-muted-foreground">{student.matric_number}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge variant="outline" className="text-xs">{student.department}</Badge>
                          <Badge variant="outline" className="text-xs">{student.level}</Badge>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Clearance Approvals Tab */}
      {tab === 'clearance' && (
        <div className="space-y-4 animate-fade-in">
          {submissions.length === 0 ? (
            <Card className="border-border/60">
              <CardContent className="pt-12 pb-12 text-center">
                <ClipboardCheck className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
                <h3 className="text-lg font-semibold">No Clearance Submissions</h3>
                <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
                  When your assigned students submit clearance documents, they will appear here for your review and approval.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {submissions.map((sub, i) => (
                <SubmissionReviewCard key={sub.id} submission={sub} onReview={reviewSubmission} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SubmissionReviewCard({
  submission,
  onReview,
}: {
  submission: ClearanceSubmission & { task?: ClearanceTask; student?: Profile };
  onReview: (id: string, status: 'approved' | 'rejected', feedback: string) => void;
}) {
  const [feedback, setFeedback] = useState(submission.staff_feedback ?? '');
  const [processing, setProcessing] = useState(false);

  const handleReview = async (status: 'approved' | 'rejected') => {
    setProcessing(true);
    await onReview(submission.id, status, feedback);
    setProcessing(false);
  };

  const statusConfig = {
    pending: { label: 'Pending', className: 'border-warning/30 text-warning' },
    approved: { label: 'Approved', className: 'border-success/30 text-success' },
    rejected: { label: 'Rejected', className: 'border-destructive/30 text-destructive' },
  } as const;
  const sc = statusConfig[submission.status as keyof typeof statusConfig] ?? statusConfig.pending;

  return (
    <Card className="border-border/60 shadow-sm animate-slide-up" style={{ animationDelay: '0.05s' }}>
      <CardContent className="pt-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{submission.task?.title ?? 'Unknown Task'}</span>
                <Badge variant="outline" className={cn('text-xs', sc.className)}>{sc.label}</Badge>
              </div>
              {submission.task?.description && (
                <p className="text-sm text-muted-foreground">{submission.task.description}</p>
              )}
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mt-1">
                <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" />{submission.student?.full_name ?? 'Unknown'}</span>
                <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" />{submission.student?.matric_number ?? 'N/A'}</span>
                <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{new Date(submission.submitted_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span>
              </div>
            </div>
          </div>

          {submission.notes && (
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground mb-1">Student Notes:</p>
              <p className="text-sm">{submission.notes}</p>
            </div>
          )}

          {submission.document_url && (
            <a href={submission.document_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
              <FileText className="h-4 w-4" /> View submitted document
            </a>
          )}

          {submission.status === 'pending' ? (
            <>
              <Separator />
              <div className="space-y-2">
                <Label htmlFor={`feedback-${submission.id}`}>Feedback (optional for approval, required for rejection)</Label>
                <Textarea
                  id={`feedback-${submission.id}`}
                  placeholder="Provide feedback to the student..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  rows={2}
                />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => handleReview('approved')} disabled={processing}>
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Approve
                </Button>
                <Button size="sm" variant="destructive" onClick={() => handleReview('rejected')} disabled={processing || !feedback}>
                  <AlertCircle className="mr-1.5 h-3.5 w-3.5" /> Reject
                </Button>
              </div>
            </>
          ) : (
            submission.staff_feedback && (
              <div className="rounded-lg bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground mb-1">Your Feedback:</p>
                <p className="text-sm">{submission.staff_feedback}</p>
                {submission.reviewed_at && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Reviewed on {new Date(submission.reviewed_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                )}
              </div>
            )
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: string }) {
  const config = {
    delivered: { label: 'Delivered', className: 'border-warning/30 text-warning' },
    viewed: { label: 'Viewed', className: 'border-blue-500/30 text-blue-500' },
    acknowledged: { label: 'Acknowledged', className: 'border-success/30 text-success' },
  } as const;
  const c = config[status as keyof typeof config] ?? config.delivered;
  return <Badge variant="outline" className={`text-xs ${c.className}`}>{c.label}</Badge>;
}

export default function StaffPortalPage() {
  return (
    <ProtectedRoute role="staff">
      <StaffPortalContent />
    </ProtectedRoute>
  );
}
