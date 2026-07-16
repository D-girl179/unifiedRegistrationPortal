'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/protected-route';
import { ProgressTracker } from '@/components/progress-tracker';
import { useAuth } from '@/lib/auth-context';
import { supabase, FeeItem, Payment, ReceiptNotification, StaffProfile, ClearanceTask, ClearanceSubmission } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
  BookOpen,
  Building2,
  GraduationCap,
  CreditCard,
  Receipt,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Clock,
  User,
  Mail,
  Briefcase,
  ClipboardCheck,
} from 'lucide-react';

const categoryConfig = {
  core: { label: 'Core Courses', icon: BookOpen, color: 'text-primary' },
  faculty: { label: 'Faculty & Departmental Dues', icon: Building2, color: 'text-secondary' },
  borrowed: { label: 'Borrowed Courses', icon: GraduationCap, color: 'text-success' },
} as const;

function DashboardContent() {
  const { profile, user } = useAuth();
  const [feeItems, setFeeItems] = useState<FeeItem[]>([]);
  const [paidFeeIds, setPaidFeeIds] = useState<Set<string>>(new Set());
  const [notifStatus, setNotifStatus] = useState<Record<string, { status: string; staff_name: string }>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [advisor, setAdvisor] = useState<StaffProfile | null>(null);
  const [clearanceStats, setClearanceStats] = useState<{ total: number; approved: number; pending: number }>({ total: 0, approved: 0, pending: 0 });

  useEffect(() => {
    if (!profile) return;

    const loadData = async () => {
      setLoading(true);
      setError(null);

      const { data: fees, error: feeError } = await supabase
        .from('fee_items')
        .select('*')
        .eq('is_active', true)
        .order('category', { ascending: true });

      if (feeError) {
        setError(feeError.message);
        setLoading(false);
        return;
      }

      const relevantFees = (fees as FeeItem[]).filter((fee) => {
        if (fee.department === 'ALL') return true;
        return fee.department === profile.department;
      });

      setFeeItems(relevantFees);

      const { data: payments } = await supabase
        .from('payments')
        .select(`
          id,
          payment_splits (
            fee_item_id
          )
        `)
        .eq('user_id', user!.id)
        .eq('status', 'success');

      const paidIds = new Set<string>();
      (payments ?? []).forEach((p: any) => {
        (p.payment_splits ?? []).forEach((s: any) => {
          paidIds.add(s.fee_item_id);
        });
      });
      setPaidFeeIds(paidIds);
      setSelected(new Set());

      // Fetch notification status for paid fees
      const { data: notifs } = await supabase
        .from('receipt_notifications')
        .select('fee_item_id, status, staff_name')
        .in('fee_item_id', Array.from(paidIds));

      const statusMap: Record<string, { status: string; staff_name: string }> = {};
      (notifs ?? []).forEach((n: any) => {
        statusMap[n.fee_item_id] = { status: n.status, staff_name: n.staff_name };
      });
      setNotifStatus(statusMap);

      // Fetch advisor and clearance stats in parallel
      const [advisorResult, taskResult, subResult] = await Promise.all([
        supabase.from('advisors').select('staff:staff_profiles(*)').eq('student_id', user!.id).maybeSingle(),
        supabase.from('clearance_tasks').select('id').eq('is_active', true).eq('level', profile.level),
        supabase.from('clearance_submissions').select('status').eq('student_id', user!.id),
      ]);

      if (advisorResult.data?.staff) setAdvisor(advisorResult.data.staff as unknown as StaffProfile);

      const totalTasks = (taskResult.data ?? []).length;
      const subs = (subResult.data ?? []) as any[];
      const approved = subs.filter((s) => s.status === 'approved').length;
      const pending = subs.filter((s) => s.status === 'pending').length;
      setClearanceStats({ total: totalTasks, approved, pending });

      setLoading(false);
    };

    loadData();

    const channel = supabase
      .channel('payment_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'payments' }, () => {
        loadData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, user]);

  const unpaidFees = useMemo(() => feeItems.filter((f) => !paidFeeIds.has(f.id)), [feeItems, paidFeeIds]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = useMemo(() => unpaidFees.filter((f) => selected.has(f.id)), [unpaidFees, selected]);
  const selectedTotal = useMemo(() => selectedItems.reduce((sum, f) => sum + f.amount, 0), [selectedItems]);

  const groupedFees = useMemo(() => {
    const groups: Record<string, FeeItem[]> = { core: [], faculty: [], borrowed: [] };
    feeItems.forEach((f) => groups[f.category]?.push(f));
    return groups;
  }, [feeItems]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-12">
        <Card className="border-destructive/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-2 animate-fade-in">
        <h1 className="text-3xl font-bold font-display">Registration Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back, {profile?.full_name}. Here's your semester registration overview.
        </p>
      </div>

      {/* Profile + Progress */}
      <div className="mb-8 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-border/60 shadow-sm animate-slide-up">
          <CardHeader>
            <CardTitle className="text-lg">Student Profile</CardTitle>
            <CardDescription>Your registration information</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Name</p>
                <p className="mt-1 font-semibold">{profile?.full_name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Matric No.</p>
                <p className="mt-1 font-semibold">{profile?.matric_number}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Department</p>
                <p className="mt-1 font-semibold">{profile?.department}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Level</p>
                <p className="mt-1 font-semibold">{profile?.level}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm animate-slide-up" style={{ animationDelay: '0.1s' }}>
          <CardHeader>
            <CardTitle className="text-lg">Registration Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <ProgressTracker total={feeItems.length} paid={paidFeeIds.size} />
          </CardContent>
        </Card>
      </div>

      {/* Advisor + Clearance Quick Access */}
      <div className="mb-8 grid gap-6 lg:grid-cols-2 animate-slide-up" style={{ animationDelay: '0.15s' }}>
        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2"><Briefcase className="h-5 w-5 text-primary" /> Your Advisor</CardTitle>
          </CardHeader>
          <CardContent>
            {advisor ? (
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">
                  {advisor.full_name?.charAt(0) ?? '?'}
                </div>
                <div>
                  <p className="font-semibold">{advisor.full_name}</p>
                  <p className="text-xs text-muted-foreground">{advisor.title ?? 'Staff'} — {advisor.department}</p>
                  <a href={`mailto:${advisor.email}`} className="text-xs text-primary hover:underline flex items-center gap-1 mt-1">
                    <Mail className="h-3 w-3" /> {advisor.email}
                  </a>
                </div>
              </div>
            ) : (
              <div className="text-center py-3">
                <User className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground">No advisor assigned yet. Visit the clearance page for more info.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-primary" /> Clearance Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-muted-foreground">{profile?.level} tasks</span>
              <span className="text-sm font-bold">{clearanceStats.approved}/{clearanceStats.total} approved</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-success transition-all duration-700"
                style={{ width: `${clearanceStats.total > 0 ? (clearanceStats.approved / clearanceStats.total) * 100 : 0}%` }}
              />
            </div>
            {clearanceStats.pending > 0 && (
              <p className="text-xs text-warning mt-2 flex items-center gap-1">
                <Clock className="h-3 w-3" /> {clearanceStats.pending} pending review
              </p>
            )}
            <Button variant="outline" size="sm" className="mt-3 w-full" asChild>
              <Link href="/clearance"><ClipboardCheck className="mr-2 h-3.5 w-3.5" /> Go to Clearance</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Fee Checklist */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {feeItems.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-muted-foreground">
                No fee items found for your department. Please contact support.
              </CardContent>
            </Card>
          ) : (
            (Object.keys(groupedFees) as Array<keyof typeof categoryConfig>).map((category) => {
              const config = categoryConfig[category];
              const Icon = config.icon;
              const fees = groupedFees[category];
              if (fees.length === 0) return null;

              return (
                <Card key={category} className="border-border/60 shadow-sm animate-slide-up">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Icon className={`h-5 w-5 ${config.color}`} />
                      <CardTitle className="text-lg">{config.label}</CardTitle>
                      <Badge variant="secondary" className="ml-auto">{fees.length}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {fees.map((fee) => {
                      const isPaid = paidFeeIds.has(fee.id);
                      const isSelected = selected.has(fee.id);
                      return (
                        <div
                          key={fee.id}
                          className={`flex items-center gap-3 rounded-lg border p-3 transition-all ${
                            isPaid
                              ? 'border-success/30 bg-success/5'
                              : isSelected
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:border-primary/30 hover:bg-muted/50'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                          ) : (
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleSelect(fee.id)}
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-medium ${isPaid ? 'text-muted-foreground line-through' : ''}`}>
                              {fee.name}
                            </p>
                            {fee.description && (
                              <p className="text-xs text-muted-foreground truncate">{fee.description}</p>
                            )}
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                              <span className="text-xs text-muted-foreground">
                                → {fee.recipient_account}
                              </span>
                              {fee.staff_name && (
                                <span className="text-xs text-muted-foreground flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  {fee.staff_name}
                                </span>
                              )}
                            </div>
                            {isPaid && notifStatus[fee.id] && (
                              <div className="flex items-center gap-1.5 mt-1">
                                <Mail className="h-3 w-3 text-primary" />
                                <span className="text-xs text-primary">
                                  Receipt sent to {notifStatus[fee.id].staff_name}
                                </span>
                                <NotifStatusBadge status={notifStatus[fee.id].status} />
                              </div>
                            )}
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-bold">₦{fee.amount.toLocaleString()}</p>
                            {isPaid && (
                              <Badge variant="outline" className="mt-1 border-success/30 text-success text-xs">
                                Paid
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>

        {/* Checkout Summary */}
        <div className="lg:sticky lg:top-20 h-fit space-y-4 animate-slide-up" style={{ animationDelay: '0.15s' }}>
          <Card className="border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" />
                Checkout Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedItems.length === 0 ? (
                <div className="text-center py-6">
                  <Clock className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Select fees from your checklist to begin checkout.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {selectedItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground truncate pr-2">{item.name}</span>
                        <span className="font-medium shrink-0">₦{item.amount.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Total</span>
                    <span className="text-xl font-bold text-primary">
                      ₦{selectedTotal.toLocaleString()}
                    </span>
                  </div>
                  <Button className="w-full" size="lg" asChild>
                    <Link href={`/checkout?items=${Array.from(selected).join(',')}`}>
                      <CreditCard className="mr-2 h-4 w-4" />
                      Pay ₦{selectedTotal.toLocaleString()}
                    </Link>
                  </Button>
                  <p className="text-xs text-center text-muted-foreground">
                    One transaction splits automatically to all accounts.
                  </p>
                </>
              )}
              <Separator />
              <Button variant="outline" className="w-full" asChild>
                <Link href="/receipts">
                  <Receipt className="mr-2 h-4 w-4" />
                  View Past Receipts
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedRoute role="student">
      <DashboardContent />
    </ProtectedRoute>
  );
}

function NotifStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    delivered: { label: 'Delivered', className: 'border-warning/30 text-warning' },
    viewed: { label: 'Viewed', className: 'border-blue-500/30 text-blue-500' },
    acknowledged: { label: 'Acknowledged', className: 'border-success/30 text-success' },
  };
  const c = config[status] ?? config.delivered;
  return (
    <Badge variant="outline" className={`text-xs ${c.className}`}>
      {c.label}
    </Badge>
  );
}
