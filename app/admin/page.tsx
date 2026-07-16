'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { supabase, ReceiptNotification } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import {
  Mail,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Bell,
  User,
  FileText,
  AlertCircle,
} from 'lucide-react';

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<ReceiptNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'delivered' | 'viewed' | 'acknowledged'>('all');

  useEffect(() => {
    if (!user) return;

    const loadNotifications = async () => {
      setLoading(true);
      setError(null);

      const { data, error } = await supabase
        .from('receipt_notifications')
        .select('*')
        .eq('staff_email', user.email!)
        .order('created_at', { ascending: false });

      if (error) {
        setError(error.message);
      } else {
        setNotifications(data as ReceiptNotification[]);
      }
      setLoading(false);
    };

    loadNotifications();

    const channel = supabase
      .channel('admin_notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'receipt_notifications' }, () => {
        loadNotifications();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const markViewed = async (id: string) => {
    const { error } = await supabase
      .from('receipt_notifications')
      .update({ status: 'viewed', viewed_at: new Date().toISOString() })
      .eq('id', id)
      .in('status', ['delivered']);

    if (!error) {
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, status: 'viewed', viewed_at: new Date().toISOString() } : n
        )
      );
    }
  };

  const markAcknowledged = async (id: string) => {
    const { error } = await supabase
      .from('receipt_notifications')
      .update({ status: 'acknowledged', acknowledged_at: new Date().toISOString() })
      .eq('id', id);

    if (!error) {
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, status: 'acknowledged', acknowledged_at: new Date().toISOString() }
            : n
        )
      );
    }
  };

  const filtered = filter === 'all' ? notifications : notifications.filter((n) => n.status === filter);

  const stats = {
    total: notifications.length,
    delivered: notifications.filter((n) => n.status === 'delivered').length,
    viewed: notifications.filter((n) => n.status === 'viewed').length,
    acknowledged: notifications.filter((n) => n.status === 'acknowledged').length,
  };

  if (authLoading || loading) {
    return (
      <div className="container mx-auto px-4 lg:px-6 py-8 space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-12">
        <Card className="max-w-md mx-auto">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-muted-foreground">Please sign in to access the staff portal.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      <div className="mb-8 animate-fade-in">
        <div className="flex items-center gap-2">
          <Bell className="h-6 w-6 text-primary" />
          <h1 className="text-3xl font-bold font-display">Staff Receipt Portal</h1>
        </div>
        <p className="text-muted-foreground mt-1">
          Receipts for fees assigned to {user.email}. Students are notified when you acknowledge.
        </p>
      </div>

      {/* Stats */}
      <div className="mb-8 grid gap-4 sm:grid-cols-4 animate-slide-up">
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              <span className="text-2xl font-bold">{stats.total}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Total Receipts</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-warning" />
              <span className="text-2xl font-bold">{stats.delivered}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Delivered</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-blue-500" />
              <span className="text-2xl font-bold">{stats.viewed}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Viewed</p>
          </CardContent>
        </Card>
        <Card className="border-border/60 shadow-sm">
          <CardContent className="pt-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              <span className="text-2xl font-bold">{stats.acknowledged}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Acknowledged</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="mb-6 flex gap-2">
        {(['all', 'delivered', 'viewed', 'acknowledged'] as const).map((f) => (
          <Button
            key={f}
            variant={filter === f ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter(f)}
            className="capitalize"
          >
            {f}
          </Button>
        ))}
      </div>

      {/* Notifications */}
      {error ? (
        <Card className="border-destructive/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-border/60">
          <CardContent className="pt-12 pb-12 text-center">
            <Mail className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold">No Receipts</h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
              {notifications.length === 0
                ? 'When students pay for fees assigned to you, their receipts will appear here.'
                : 'No receipts match this filter.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((notif, i) => (
            <Card
              key={notif.id}
              className="border-border/60 shadow-sm hover:shadow-md transition-shadow animate-slide-up"
              style={{ animationDelay: `${i * 0.04}s` }}
            >
              <CardContent className="pt-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{notif.fee_name}</span>
                      <StatusBadge status={notif.status} />
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" />
                        {notif.student_name}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" />
                        {notif.student_matric}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(notif.created_at).toLocaleString('en-NG', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-xl font-bold text-primary">
                      ₦{notif.amount.toLocaleString()}
                    </span>
                    <div className="flex gap-2">
                      {notif.status === 'delivered' && (
                        <Button size="sm" variant="outline" onClick={() => markViewed(notif.id)}>
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                          Mark Viewed
                        </Button>
                      )}
                      {notif.status !== 'acknowledged' && (
                        <Button size="sm" onClick={() => markAcknowledged(notif.id)}>
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Acknowledge
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                {notif.status === 'acknowledged' && notif.acknowledged_at && (
                  <>
                    <Separator className="my-3" />
                    <p className="text-xs text-success flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Acknowledged on {new Date(notif.acknowledged_at).toLocaleString('en-NG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const config = {
    delivered: { label: 'Delivered', className: 'border-warning/30 text-warning' },
    viewed: { label: 'Viewed', className: 'border-blue-500/30 text-blue-500' },
    acknowledged: { label: 'Acknowledged', className: 'border-success/30 text-success' },
  } as const;

  const c = config[status as keyof typeof config] ?? config.delivered;

  return (
    <Badge variant="outline" className={`text-xs ${c.className}`}>
      {c.label}
    </Badge>
  );
}
