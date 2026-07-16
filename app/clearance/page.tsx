'use client';

import { useEffect, useState, useMemo } from 'react';
import { ProtectedRoute } from '@/components/protected-route';
import { useAuth } from '@/lib/auth-context';
import { supabase, ClearanceTask, ClearanceSubmission, StaffProfile, Advisor } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  ClipboardCheck, CheckCircle2, Clock, AlertCircle, Loader2,
  FileText, User, Mail, Upload, X, Briefcase,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type SubmissionWithTask = ClearanceSubmission & { task?: ClearanceTask };

function ClearanceContent() {
  const { profile, user } = useAuth();
  const [tasks, setTasks] = useState<ClearanceTask[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionWithTask[]>([]);
  const [advisor, setAdvisor] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingTask, setSubmittingTask] = useState<string | null>(null);
  const [submitForm, setSubmitForm] = useState({ notes: '', documentUrl: '' });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!profile || !user) return;

    const loadData = async () => {
      setLoading(true);
      setError(null);

      const [taskResult, subResult, advisorResult] = await Promise.all([
        supabase.from('clearance_tasks').select('*').eq('is_active', true).order('level', { ascending: true }),
        supabase.from('clearance_submissions').select('*, task:clearance_tasks(*)').eq('student_id', user.id),
        supabase
          .from('advisors')
          .select('staff:staff_profiles(*)')
          .eq('student_id', user.id)
          .maybeSingle() as any,
      ]);

      if (taskResult.error) setError(taskResult.error.message);
      else {
        // Filter tasks for student's level (and tasks with no department restriction)
        const relevantTasks = (taskResult.data as ClearanceTask[]).filter((t) => {
          if (t.level !== profile.level) return false;
          if (!t.department) return true;
          return t.department === profile.department;
        });
        setTasks(relevantTasks);
      }

      if (!subResult.error) {
        setSubmissions(subResult.data as SubmissionWithTask[]);
      }

      if (!advisorResult.error && advisorResult.data?.staff) {
        setAdvisor(advisorResult.data.staff as StaffProfile);
      }

      setLoading(false);
    };

    loadData();

    const channel = supabase
      .channel('clearance_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'clearance_submissions' }, () => loadData())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'clearance_submissions' }, () => loadData())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [profile, user]);

  const submissionsByTask = useMemo(() => {
    const map: Record<string, SubmissionWithTask> = {};
    submissions.forEach((s) => { if (s.task_id) map[s.task_id] = s; });
    return map;
  }, [submissions]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const approved = tasks.filter((t) => submissionsByTask[t.id]?.status === 'approved').length;
    const pending = tasks.filter((t) => submissionsByTask[t.id]?.status === 'pending').length;
    const rejected = tasks.filter((t) => submissionsByTask[t.id]?.status === 'rejected').length;
    const notSubmitted = total - approved - pending - rejected;
    return { total, approved, pending, rejected, notSubmitted };
  }, [tasks, submissionsByTask]);

  const handleFileUpload = async (file: File) => {
    if (!user) return;
    setUploading(true);
    const ext = file.name.split('.').pop();
    const fileName = `${user.id}/${Date.now()}.${ext}`;

    const { data, error: uploadError } = await supabase.storage
      .from('clearance-documents')
      .upload(fileName, file);

    if (uploadError) {
      // If bucket doesn't exist, fall back to storing the file name as a reference
      setSubmitForm((prev) => ({ ...prev, documentUrl: file.name }));
    } else {
      const { data: urlData } = supabase.storage
        .from('clearance-documents')
        .getPublicUrl(fileName);
      setSubmitForm((prev) => ({ ...prev, documentUrl: urlData.publicUrl }));
    }
    setUploading(false);
  };

  const handleSubmit = async (taskId: string) => {
    if (!user) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    if (task.requires_document && !submitForm.documentUrl) {
      setError('Please upload a document for this task.');
      return;
    }

    setSubmittingTask(taskId);
    setError(null);

    const { error: insertError } = await supabase.from('clearance_submissions').insert({
      student_id: user.id,
      task_id: taskId,
      status: 'pending',
      document_url: submitForm.documentUrl || null,
      notes: submitForm.notes || null,
    });

    if (insertError) {
      if (insertError.code === '23505') {
        setError('You have already submitted this clearance task.');
      } else {
        setError(insertError.message);
      }
    } else {
      setSubmitForm({ notes: '', documentUrl: '' });
      setSubmittingTask(null);
    }
  };

  const handleResubmit = async (taskId: string) => {
    if (!user) return;
    const existing = submissionsByTask[taskId];
    if (!existing) return;

    const { error: updateError } = await supabase
      .from('clearance_submissions')
      .update({
        status: 'pending',
        document_url: submitForm.documentUrl || existing.document_url,
        notes: submitForm.notes || existing.notes,
        staff_feedback: null,
        reviewed_at: null,
        reviewed_by: null,
      })
      .eq('id', existing.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setSubmitForm({ notes: '', documentUrl: '' });
      setSubmittingTask(null);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 lg:px-6 py-8 space-y-4">
        <Skeleton className="h-10 w-48" />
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
          <ClipboardCheck className="h-6 w-6 text-primary" />
          <h1 className="text-3xl font-bold font-display">Clearance & Documentation</h1>
        </div>
        <p className="text-muted-foreground mt-1">
          Complete your clearance tasks for {profile?.level}. Your advisor reviews and approves each submission.
        </p>
      </div>

      {/* Advisor Info + Stats */}
      <div className="mb-8 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 border-border/60 shadow-sm animate-slide-up">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2"><Briefcase className="h-5 w-5 text-primary" /> Your Advisor</CardTitle>
          </CardHeader>
          <CardContent>
            {advisor ? (
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">
                    {advisor.full_name?.charAt(0) ?? '?'}
                  </div>
                  <div>
                    <p className="font-semibold">{advisor.full_name}</p>
                    <p className="text-xs text-muted-foreground">{advisor.title ?? 'Staff'}</p>
                    <p className="text-xs text-muted-foreground">{advisor.department}</p>
                    <a href={`mailto:${advisor.email}`} className="text-xs text-primary hover:underline flex items-center gap-1 mt-1">
                      <Mail className="h-3 w-3" /> {advisor.email}
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <User className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground">No advisor assigned yet. Contact your department office.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 border-border/60 shadow-sm animate-slide-up" style={{ animationDelay: '0.1s' }}>
          <CardHeader>
            <CardTitle className="text-lg">Clearance Progress — {profile?.level}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="text-center">
                <div className="text-3xl font-bold text-success">{stats.approved}</div>
                <p className="text-xs text-muted-foreground mt-1">Approved</p>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-warning">{stats.pending}</div>
                <p className="text-xs text-muted-foreground mt-1">Pending</p>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-destructive">{stats.rejected}</div>
                <p className="text-xs text-muted-foreground mt-1">Rejected</p>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-muted-foreground">{stats.notSubmitted}</div>
                <p className="text-xs text-muted-foreground mt-1">Not Submitted</p>
              </div>
            </div>
            <Separator className="my-4" />
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Overall Progress</span>
              <span className="text-sm font-bold">{stats.approved}/{stats.total} complete</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-success transition-all duration-700"
                style={{ width: `${stats.total > 0 ? (stats.approved / stats.total) * 100 : 0}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Error */}
      {error && (
        <Card className="mb-6 border-destructive/30 animate-scale-in">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-5 w-5" /><span>{error}</span></div>
          </CardContent>
        </Card>
      )}

      {/* Clearance Tasks */}
      {tasks.length === 0 ? (
        <Card className="border-border/60">
          <CardContent className="pt-12 pb-12 text-center">
            <ClipboardCheck className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold">No Clearance Tasks</h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
              There are no clearance tasks configured for your level ({profile?.level}). Please check back later or contact support.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {tasks.map((task, i) => {
            const submission = submissionsByTask[task.id];
            const isExpanded = submittingTask === task.id;

            return (
              <Card key={task.id} className="border-border/60 shadow-sm animate-slide-up" style={{ animationDelay: `${i * 0.05}s` }}>
                <CardContent className="pt-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold">{task.title}</span>
                        {submission ? (
                          <SubmissionStatusBadge status={submission.status} />
                        ) : (
                          <Badge variant="outline" className="text-xs border-muted-foreground/30 text-muted-foreground">Not Submitted</Badge>
                        )}
                      </div>
                      {task.description && <p className="text-sm text-muted-foreground">{task.description}</p>}
                      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                        {task.requires_document && (
                          <span className="flex items-center gap-1"><FileText className="h-3 w-3" /> Document required</span>
                        )}
                        <span className="flex items-center gap-1"><User className="h-3 w-3" /> Reviewed by your advisor</span>
                      </div>

                      {/* Submission status details */}
                      {submission?.status === 'approved' && (
                        <div className="rounded-lg bg-success/5 border border-success/20 p-3 mt-2">
                          <p className="text-sm text-success flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4" /> Approved
                            {submission.reviewed_at && ` on ${new Date(submission.reviewed_at).toLocaleDateString('en-NG')}`}
                          </p>
                          {submission.staff_feedback && <p className="text-xs text-muted-foreground mt-1">"{submission.staff_feedback}"</p>}
                        </div>
                      )}
                      {submission?.status === 'rejected' && (
                        <div className="rounded-lg bg-destructive/5 border border-destructive/20 p-3 mt-2">
                          <p className="text-sm text-destructive flex items-center gap-1.5">
                            <AlertCircle className="h-4 w-4" /> Rejected
                            {submission.reviewed_at && ` on ${new Date(submission.reviewed_at).toLocaleDateString('en-NG')}`}
                          </p>
                          {submission.staff_feedback && <p className="text-xs text-muted-foreground mt-1">"{submission.staff_feedback}"</p>}
                          {submission.document_url && (
                            <a href={submission.document_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1 mt-1">
                              <FileText className="h-3 w-3" /> View submitted document
                            </a>
                          )}
                        </div>
                      )}
                      {submission?.status === 'pending' && (
                        <div className="rounded-lg bg-warning/5 border border-warning/20 p-3 mt-2">
                          <p className="text-sm text-warning flex items-center gap-1.5">
                            <Clock className="h-4 w-4" /> Awaiting advisor review
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">Submitted on {new Date(submission.submitted_at).toLocaleDateString('en-NG')}</p>
                          {submission.document_url && (
                            <a href={submission.document_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1 mt-1">
                              <FileText className="h-3 w-3" /> View submitted document
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Button */}
                    <div className="shrink-0">
                      {!submission && (
                        <Button
                          size="sm"
                          variant={isExpanded ? 'ghost' : 'default'}
                          onClick={() => {
                            if (isExpanded) { setSubmittingTask(null); setSubmitForm({ notes: '', documentUrl: '' }); }
                            else setSubmittingTask(task.id);
                          }}
                        >
                          {isExpanded ? <><X className="mr-1.5 h-3.5 w-3.5" /> Cancel</> : <><Upload className="mr-1.5 h-3.5 w-3.5" /> Submit</>}
                        </Button>
                      )}
                      {submission?.status === 'rejected' && (
                        <Button size="sm" variant="outline" onClick={() => setSubmittingTask(task.id)}>
                          <Upload className="mr-1.5 h-3.5 w-3.5" /> Resubmit
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Submission Form */}
                  {isExpanded && (!submission || submission.status === 'rejected') && (
                    <div className="mt-4 rounded-lg border border-border p-4 space-y-4 animate-fade-in">
                      {task.requires_document && (
                        <div className="space-y-2">
                          <Label htmlFor={`file-${task.id}`}>Upload Document</Label>
                          <Input
                            id={`file-${task.id}`}
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload(file);
                            }}
                          />
                          {uploading && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Uploading...</p>}
                          {submitForm.documentUrl && <p className="text-xs text-success flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Document uploaded</p>}
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor={`notes-${task.id}`}>Notes (optional)</Label>
                        <Textarea
                          id={`notes-${task.id}`}
                          placeholder="Add any notes for your advisor..."
                          value={submitForm.notes}
                          onChange={(e) => setSubmitForm({ ...submitForm, notes: e.target.value })}
                          rows={2}
                        />
                      </div>
                      <Button
                        onClick={() => submission ? handleResubmit(task.id) : handleSubmit(task.id)}
                        disabled={task.requires_document && !submitForm.documentUrl && !submission?.document_url}
                      >
                        {submission ? 'Resubmit for Review' : 'Submit for Review'}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SubmissionStatusBadge({ status }: { status: string }) {
  const config = {
    pending: { label: 'Pending Review', className: 'border-warning/30 text-warning' },
    approved: { label: 'Approved', className: 'border-success/30 text-success' },
    rejected: { label: 'Rejected', className: 'border-destructive/30 text-destructive' },
  } as const;
  const c = config[status as keyof typeof config] ?? config.pending;
  return <Badge variant="outline" className={`text-xs ${c.className}`}>{c.label}</Badge>;
}

export default function ClearancePage() {
  return (
    <ProtectedRoute role="student">
      <ClearanceContent />
    </ProtectedRoute>
  );
}
