'use client';

declare global {
  interface Window {
    PaystackPop: {
      newTransaction: (config: PaystackConfig) => PaystackPopup;
    };
  }
}

export type PaystackConfig = {
  key: string;
  email: string;
  amount: number;
  currency?: string;
  reference?: string;
  channels?: string[];
  metadata?: {
    custom_fields: Array<{ display_name: string; variable_name: string; value: string }>;
  };
  onSuccess: (transaction: PaystackTransaction) => void;
  onCancel: () => void;
  onError?: (error: any) => void;
};

export type PaystackTransaction = {
  reference: string;
  trans: string;
  status: string;
  transaction: string;
  amount: number;
  currency: string;
  message?: string;
};

export type PaystackPopup = {
  cancelTransaction: (id: string) => void;
};

export function initiatePaystackPayment(config: PaystackConfig): Promise<PaystackTransaction> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.PaystackPop) {
      reject(new Error('Paystack library not loaded. Please refresh and try again.'));
      return;
    }

    const popup = window.PaystackPop.newTransaction({
      ...config,
      onSuccess: (transaction: PaystackTransaction) => resolve(transaction),
      onCancel: () => reject(new Error('Payment was cancelled.')),
      onError: (error: any) => reject(new Error(error?.message ?? 'Payment failed.')),
    });
  });
}

export function generatePaymentReference(prefix = 'UNR'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
}
