'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/protected-route';
import { useAuth } from '@/lib/auth-context';
import { supabase, FeeItem } from '@/lib/supabase/client';
import { initiatePaystackPayment, generatePaymentReference } from '@/lib/paystack';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  CreditCard,
  Loader2,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Building2,
  AlertCircle,
} from 'lucide-react';

type CheckoutPhase = 'review' | 'processing' | 'success' | 'error';

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, user } = useAuth();
  const [feeItems, setFeeItems] = useState<FeeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<CheckoutPhase>('review');
  const [paymentRef, setPaymentRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const itemIds = useMemo(() => {
    const param = searchParams.get('items');
    if (!param) return [];
    return param.split(',').filter(Boolean);
  }, [searchParams]);

  useEffect(() => {
    if (itemIds.length === 0) {
      router.replace('/dashboard');
      return;
    }

    const loadFees = async () => {
      const { data, error } = await supabase
        .from('fee_items')
        .select('*')
        .in('id', itemIds);

      if (error) {
        setError(error.message);
      } else {
        setFeeItems(data as FeeItem[]);
      }
      setLoading(false);
    };

    loadFees();
  }, [itemIds, router]);

  const total = useMemo(() => feeItems.reduce((sum, f) => sum + f.amount, 0), [feeItems]);

  const splitSummary = useMemo(() => {
    const groups: Record<string, { account: string; items: FeeItem[]; total: number }> = {};
    feeItems.forEach((fee) => {
      if (!groups[fee.recipient_account]) {
        groups[fee.recipient_account] = { account: fee.recipient_account, items: [], total: 0 };
      }
      groups[fee.recipient_account].items.push(fee);
      groups[fee.recipient_account].total += fee.amount;
    });
    return Object.values(groups);
  }, [feeItems]);

  const handlePayment = async () => {
    setPhase('processing');
    setError(null);

    const paystackKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
    if (!paystackKey) {
      setError('Paystack public key not configured. Set NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY in your environment.');
      setPhase('error');
      return;
    }

    const reference = generatePaymentReference();

    try {
      const transaction = await initiatePaystackPayment({
        key: paystackKey,
        email: user!.email!,
        amount: Math.round(total * 100),
        currency: 'NGN',
        reference,
        channels: ['card', 'bank', 'ussd', 'bank_transfer'],
        metadata: {
          custom_fields: feeItems.map((fee) => ({
            display_name: fee.name,
            variable_name: fee.name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 50),
            value: `₦${fee.amount.toLocaleString()}`,
          })),
        },
        onSuccess: () => {},
        onCancel: () => {},
      });

      // Server-side verification: call the verify-payment edge function
      // which verifies the transaction with Paystack's API and persists
      // the payment, splits, and receipt notifications atomically.
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      const verifyResponse = await fetch(`${supabaseUrl}/functions/v1/verify-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
        body: JSON.stringify({
          reference: transaction.reference,
          user_id: user!.id,
          fee_item_ids: feeItems.map((f) => f.id),
        }),
      });

      if (!verifyResponse.ok) {
        const errBody = await verifyResponse.json().catch(() => ({}));
        throw new Error(errBody.error ?? `Verification failed (${verifyResponse.status})`);
      }

      const verifyResult = await verifyResponse.json();

      if (!verifyResult.success) {
        throw new Error(verifyResult.error ?? 'Payment verification failed');
      }

      // Trigger staff email notifications asynchronously (fire-and-forget)
      if (verifyResult.notifications_created > 0) {
        fetch(`${supabaseUrl}/functions/v1/send-staff-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${supabaseAnonKey}`,
          },
          body: JSON.stringify({ payment_id: verifyResult.payment_id }),
        }).catch(() => {});
      }

      setPaymentRef(transaction.reference);
      setPhase('success');
    } catch (err: any) {
      setError(err.message ?? 'Payment failed. Please try again.');
      setPhase('error');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (phase === 'success' && paymentRef) {
    return (
      <div className="container mx-auto px-4 lg:px-6 py-12">
        <div className="mx-auto max-w-2xl">
          <Card className="border-success/30 shadow-lg animate-scale-in">
            <CardContent className="pt-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
                <CheckCircle2 className="h-9 w-9 text-success" />
              </div>
              <h2 className="text-2xl font-bold font-display">Payment Successful!</h2>
              <p className="mt-2 text-muted-foreground">
                Your Paystack transaction has been processed and split across all accounts.
              </p>
              <div className="mt-4 rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">Transaction Reference</p>
                <p className="font-mono text-sm font-semibold">{paymentRef}</p>
              </div>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row justify-center">
                <Button asChild>
                  <Link href={`/receipts/${paymentRef}`}>
                    <CreditCard className="mr-2 h-4 w-4" />
                    View Clearance Slip
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/dashboard">Back to Dashboard</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      <div className="mb-8 animate-fade-in">
        <h1 className="text-3xl font-bold font-display">Checkout</h1>
        <p className="text-muted-foreground mt-1">
          Review your fees and complete payment via Paystack.
        </p>
      </div>

      {phase === 'error' && error && (
        <Card className="mb-6 border-destructive/30 animate-scale-in">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Fee Items */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-border/60 shadow-sm animate-slide-up">
            <CardHeader>
              <CardTitle className="text-lg">Fee Items ({feeItems.length})</CardTitle>
              <CardDescription>The following fees will be paid in this transaction</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {feeItems.map((fee) => (
                <div key={fee.id} className="flex items-start justify-between rounded-lg border border-border p-3">
                  <div>
                    <p className="text-sm font-medium">{fee.name}</p>
                    {fee.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">{fee.description}</p>
                    )}
                    <Badge variant="outline" className="mt-1.5 text-xs">
                      {fee.category === 'core' ? 'Core Course' : fee.category === 'faculty' ? 'Faculty Due' : 'Borrowed Course'}
                    </Badge>
                  </div>
                  <p className="text-sm font-bold shrink-0">₦{fee.amount.toLocaleString()}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Split Routing */}
          <Card className="border-border/60 shadow-sm animate-slide-up" style={{ animationDelay: '0.1s' }}>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                Payment Routing
              </CardTitle>
              <CardDescription>
                Your single payment is automatically split and routed to these accounts
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {splitSummary.map((split) => (
                <div key={split.account} className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                  <div>
                    <p className="text-sm font-medium">{split.account}</p>
                    <p className="text-xs text-muted-foreground">{split.items.length} item{split.items.length !== 1 ? 's' : ''}</p>
                    {split.items.some((f) => f.staff_name) && (
                      <p className="text-xs text-primary mt-0.5">
                        Receipt → {split.items.map((f) => f.staff_name).filter(Boolean).join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">₦{split.total.toLocaleString()}</p>
                    <Badge variant="outline" className="mt-1 border-success/30 text-success text-xs">
                      Auto-split
                    </Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Payment Summary */}
        <div className="lg:sticky lg:top-20 h-fit animate-slide-up" style={{ animationDelay: '0.15s' }}>
          <Card className="border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg">Payment Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Items</span>
                <span className="font-medium">{feeItems.length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Routing Accounts</span>
                <span className="font-medium">{splitSummary.length}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Processing Fee</span>
                <span className="font-medium text-success">Free</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-semibold">Total</span>
                <span className="text-2xl font-bold text-primary">₦{total.toLocaleString()}</span>
              </div>

              <Button
                className="w-full"
                size="lg"
                onClick={handlePayment}
                disabled={phase === 'processing'}
              >
                {phase === 'processing' ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-2 h-4 w-4" />
                    Pay ₦{total.toLocaleString()} with Paystack
                  </>
                )}
              </Button>

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                Secured by Paystack
              </div>

              <Button variant="ghost" className="w-full" asChild>
                <Link href="/dashboard">← Back to Dashboard</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedRoute>
      <CheckoutContent />
    </ProtectedRoute>
  );
}
