'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import QRCode from 'qrcode';
import { ProtectedRoute } from '@/components/protected-route';
import { useAuth } from '@/lib/auth-context';
import { supabase, Payment, PaymentSplit, FeeItem, Profile } from '@/lib/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  GraduationCap,
  CheckCircle2,
  Download,
  Loader2,
  ArrowLeft,
  QrCode,
  AlertCircle,
} from 'lucide-react';

type FullPayment = Payment & {
  payment_splits: (PaymentSplit & { fee_item: FeeItem })[];
};

function ClearanceSlipContent() {
  const params = useParams();
  const reference = params.reference as string;
  const { user } = useAuth();
  const [payment, setPayment] = useState<FullPayment | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;

    const loadData = async () => {
      // Run profile and payment queries in parallel for faster loading
      const [profileResult, paymentResult] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase
          .from('payments')
          .select(`*, payment_splits (*, fee_item:fee_items (*))`)
          .eq('reference', reference)
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

      setProfile(profileResult.data as Profile | null);

      if (paymentResult.error) {
        setError(paymentResult.error.message);
        setLoading(false);
        return;
      }

      if (!paymentResult.data) {
        setError('Receipt not found.');
        setLoading(false);
        return;
      }

      const p = paymentResult.data as FullPayment;
      setPayment(p);
      setLoading(false);

      // Generate QR code in the background (non-blocking)
      const qrPayload = JSON.stringify({
        ref: p.reference,
        uid: user.id,
        amount: p.total_amount,
        date: p.created_at,
        status: p.status,
      });
      QRCode.toDataURL(qrPayload, {
        width: 160,
        margin: 1,
        color: { dark: '#1B2E6F', light: '#ffffff' },
      }).then(setQrDataUrl).catch(() => {});
    };

    loadData();
  }, [user, reference]);

  const handleDownload = () => {
    if (!receiptRef.current) return;

    const content = receiptRef.current.innerHTML;
    const fullHtml = `<!DOCTYPE html><html><head><title>Clearance Slip — ${reference}</title>
    <style>
      body { font-family: 'Inter', system-ui, sans-serif; padding: 40px; background: #f8fafc; }
      .slip { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); overflow: hidden; }
      .header { background: #1B2E6F; color: white; padding: 24px; text-align: center; }
      .header h1 { margin: 0; font-size: 24px; }
      .header p { margin: 4px 0 0; font-size: 12px; opacity: 0.8; }
      .body { padding: 24px; }
      .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
      .row span:first-child { color: #64748b; }
      .row span:last-child { font-weight: 600; }
      .total { display: flex; justify-content: space-between; padding: 12px 0; font-size: 18px; font-weight: 700; }
      .qr { text-align: center; padding: 16px; }
      .qr img { width: 120px; height: 120px; }
      .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; background: #dcfce7; color: #16a34a; font-size: 12px; font-weight: 600; }
      .footer { text-align: center; padding: 16px; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
    </style></head><body>${content}</body></html>`;

    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearance-slip-${reference}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <div className="container mx-auto px-4 py-12">
        <Card className="border-destructive/30 max-w-md mx-auto">
          <CardContent className="pt-6 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-destructive mb-3" />
            <p className="text-muted-foreground">{error ?? 'Receipt not found.'}</p>
            <Button className="mt-4" variant="outline" asChild>
              <Link href="/receipts">Back to Receipts</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 lg:px-6 py-8">
      <div className="mb-6 flex items-center justify-between animate-fade-in">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/receipts">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Receipts
          </Link>
        </Button>
        <Button onClick={handleDownload}>
          <Download className="mr-2 h-4 w-4" />
          Download Slip
        </Button>
      </div>

      <div className="mx-auto max-w-2xl animate-scale-in">
        <div ref={receiptRef} className="slip">
          {/* Header */}
          <div className="header bg-primary text-primary-foreground p-6 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-foreground/15">
              <GraduationCap className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold font-display">University of Calabar</h1>
            <p className="text-xs opacity-80 mt-1">UniReg — Digital Clearance Slip</p>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4 bg-card rounded-b-xl border border-border/60 shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Reference</p>
                <p className="font-mono font-semibold text-sm">{payment.reference}</p>
              </div>
              <Badge variant="outline" className="border-success/30 text-success">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Verified
              </Badge>
              {payment.provider === 'paystack' && (
                <Badge variant="outline" className="text-xs">
                  via Paystack
                </Badge>
              )}
            </div>

            <Separator />

            {/* Student Info */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Student Name</p>
                <p className="font-semibold">{profile?.full_name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Matric No.</p>
                <p className="font-semibold">{profile?.matric_number ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Department</p>
                <p className="font-semibold">{profile?.department ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Level</p>
                <p className="font-semibold">{profile?.level ?? '—'}</p>
              </div>
            </div>

            <Separator />

            {/* Fee Items */}
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Fee Items</p>
              <div className="space-y-2">
                {payment.payment_splits.map((split) => (
                  <div key={split.id} className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium">{split.fee_item?.name ?? 'Fee'}</p>
                      <p className="text-xs text-muted-foreground">→ {split.recipient_account}</p>
                    </div>
                    <p className="font-semibold">₦{split.amount.toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            {/* Total */}
            <div className="flex items-center justify-between">
              <span className="font-semibold">Total Amount</span>
              <span className="text-2xl font-bold text-primary">
                ₦{payment.total_amount.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Date</span>
              <span className="font-medium">
                {new Date(payment.created_at).toLocaleString('en-NG', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>

            <Separator />

            {/* QR Code */}
            <div className="flex flex-col items-center pt-2">
              {qrDataUrl && (
                <img src={qrDataUrl} alt="Verification QR Code" className="h-32 w-32" />
              )}
              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                <QrCode className="h-3 w-3" />
                Scan to verify this clearance
              </p>
            </div>

            <div className="footer border-t pt-4 text-center text-xs text-muted-foreground">
              This is a digitally generated clearance slip from the UniReg portal.
              No physical stamp required. Verify via the QR code above.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ClearanceSlipPage() {
  return (
    <ProtectedRoute>
      <ClearanceSlipContent />
    </ProtectedRoute>
  );
}
