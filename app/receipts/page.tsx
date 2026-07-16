'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/protected-route';
import { useAuth } from '@/lib/auth-context';
import { supabase, Payment, PaymentSplit, FeeItem } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Receipt, ArrowRight, CheckCircle2, Download } from 'lucide-react';

type PaymentWithSplits = Payment & {
  payment_splits: (PaymentSplit & { fee_item: FeeItem })[];
};

function ReceiptsContent() {
  const { user } = useAuth();
  const [payments, setPayments] = useState<PaymentWithSplits[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const loadPayments = async () => {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          payment_splits (
            *,
            fee_item:fee_items (*)
          )
        `)
        .eq('user_id', user.id)
        .eq('status', 'success')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setPayments(data as PaymentWithSplits[]);
      }
      setLoading(false);
    };

    loadPayments();

    const channel = supabase
      .channel('receipts_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'payments' }, () => {
        loadPayments();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 lg:px-6 py-8 space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      <div className="mb-8 animate-fade-in">
        <h1 className="text-3xl font-bold font-display">Payment Receipts</h1>
        <p className="text-muted-foreground mt-1">
          Your transaction history and downloadable clearance slips.
        </p>
      </div>

      {payments.length === 0 ? (
        <Card className="border-border/60">
          <CardContent className="pt-12 pb-12 text-center">
            <Receipt className="mx-auto h-12 w-12 text-muted-foreground/40 mb-4" />
            <h3 className="text-lg font-semibold">No Receipts Yet</h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm mx-auto">
              Once you make a payment, your clearance slips will appear here with downloadable QR-verifiable receipts.
            </p>
            <Button className="mt-6" asChild>
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {payments.map((payment, i) => (
            <Card
              key={payment.id}
              className="border-border/60 shadow-sm hover:shadow-md transition-shadow animate-slide-up"
              style={{ animationDelay: `${i * 0.05}s` }}
            >
              <CardContent className="pt-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-success" />
                      <span className="font-semibold">{payment.reference}</span>
                      <Badge variant="outline" className="border-success/30 text-success text-xs">
                        Successful
                      </Badge>
                      {payment.provider === 'paystack' && (
                        <Badge variant="outline" className="text-xs">
                          Paystack
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {new Date(payment.created_at).toLocaleDateString('en-NG', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {payment.payment_splits.map((split) => (
                        <Badge key={split.id} variant="secondary" className="text-xs">
                          {split.fee_item?.name ?? 'Fee'}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">Total Paid</p>
                      <p className="text-xl font-bold text-primary">
                        ₦{payment.total_amount.toLocaleString()}
                      </p>
                    </div>
                    <Button asChild>
                      <Link href={`/receipts/${payment.reference}`}>
                        View Slip
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReceiptsPage() {
  return (
    <ProtectedRoute>
      <ReceiptsContent />
    </ProtectedRoute>
  );
}
