import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Check,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildUpiPaymentUri, formatRupees } from '../data/seed';
import type { Shop } from '../types';

export type UpiCheckoutMode = 'khata' | 'revival';

interface UpiCheckoutModalProps {
  mode: UpiCheckoutMode;
  shop: Shop;
  customerName: string;
  amount: number;
  onConfirmSimulatedPayment: (utrNumber: string) => void;
  onClose: () => void;
}

function generateUtrNumber(): string {
  const prefix = String(Math.floor(4000 + Math.random() * 5000));
  let rest = '';
  for (let i = 0; i < 8; i += 1) {
    rest += String(Math.floor(Math.random() * 10));
  }
  return `${prefix}${rest}`;
}

export function UpiCheckoutModal({
  mode,
  shop,
  customerName,
  amount,
  onConfirmSimulatedPayment,
  onClose,
}: UpiCheckoutModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    utrNumber: string;
    paidAmount: number;
    paidAt: string;
  } | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const transactionNote =
    mode === 'revival'
      ? `TVARITA Revival Penalty - ${customerName}`
      : `${shop.name} Khata Settlement - ${customerName}`;

  const upiUri = buildUpiPaymentUri({
    upiId: shop.upiId,
    payeeName: shop.name,
    amount,
    note: transactionNote,
  });

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#18181B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [upiUri]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSimulateSuccess = () => {
    const utrNumber = generateUtrNumber();
    const paidAt = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setReceipt({
      utrNumber,
      paidAmount: amount,
      paidAt,
    });
    onConfirmSimulatedPayment(utrNumber);
  };

  const handleCopyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(shop.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-modal-heading"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E4E4E0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EFEFEB] px-6 py-5">
          <div>
            <p className="text-xs font-semibold text-[#0F5132]">
              NPCI UPI Checkout · Sandbox
            </p>
            <h2
              id="upi-modal-heading"
              className="mt-1 font-display text-xl font-bold text-[#18181B]"
            >
              {receipt
                ? 'Payment Receipt'
                : mode === 'revival'
                  ? 'Pay ₹50 Revival Penalty'
                  : 'Settle Khata via UPI'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI checkout modal"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#E4E4E0] text-[#57534E] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Receipt View OR QR Payment View */}
        {receipt ? (
          <div className="p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>

            <h3 className="mt-4 font-display text-2xl font-bold text-[#15803D]">
              Payment Successful
            </h3>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#18181B]">
              {formatRupees(receipt.paidAmount)}
            </p>

            <p className="mt-2 text-sm text-[#57534E]">
              {mode === 'revival'
                ? 'Account reactivated — strikes reset to 0/3 and ordering is re-enabled.'
                : `Khata balance with ${shop.name} is now ₹0 and synced across portals.`}
            </p>

            <dl className="mt-6 divide-y divide-[#EFEFEB] rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] px-4 py-1 text-left text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-[#57534E]">
                  UTR Reference Number
                </dt>
                <dd className="font-mono text-sm font-bold tabular-nums text-[#18181B]">
                  {receipt.utrNumber}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-[#57534E]">Paid To</dt>
                <dd className="font-semibold text-[#18181B]">{shop.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-[#57534E]">UPI ID</dt>
                <dd className="font-mono text-xs text-[#18181B]">{shop.upiId}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-xs font-medium text-[#57534E]">Time</dt>
                <dd className="font-mono text-xs tabular-nums text-[#57534E]">
                  {receipt.paidAt}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={onClose}
              className="mt-6 min-h-[48px] w-full rounded-xl bg-[#15803D] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#166534]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="p-6">
            {/* Payee & Amount Summary */}
            <div className="rounded-xl border border-[#E4E4E0] bg-[#FAF9F7] p-4 text-center">
              <p className="text-xs font-medium text-[#57534E]">Paying To</p>
              <p className="mt-0.5 font-display text-lg font-bold text-[#18181B]">
                {shop.name}
              </p>

              <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#57534E]">
                <span className="font-mono font-medium text-[#18181B]">
                  {shop.upiId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  aria-label="Copy UPI ID"
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#0F5132] hover:bg-[#E6F4EC]"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <p className="mt-3 font-mono text-3xl font-bold tabular-nums text-[#0F5132]">
                {formatRupees(amount)}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                {mode === 'revival'
                  ? 'Anti-Prank Revival Penalty · Resets Strikes to 0/3'
                  : 'Full Khata Balance Settlement'}
              </p>
            </div>

            {/* Scannable NPCI UPI QR Code */}
            <div className="mt-5 flex flex-col items-center">
              <div className="rounded-2xl border border-[#E4E4E0] bg-white p-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`NPCI UPI QR code to pay ${formatRupees(amount)} to ${shop.name} (${shop.upiId})`}
                    referrerPolicy="no-referrer"
                    className="h-[200px] w-[200px]"
                  />
                ) : (
                  <div className="flex h-[200px] w-[200px] flex-col items-center justify-center bg-[#FAF9F7] text-[#57534E]">
                    <QrCode className="h-10 w-10 text-[#0F5132]" aria-hidden="true" />
                    <span className="mt-2 text-xs font-medium">Generating UPI QR...</span>
                  </div>
                )}
              </div>

              <p className="mt-2.5 text-center text-xs text-[#57534E]">
                Scan with any UPI app (GPay, PhonePe, Paytm, BHIM)
              </p>
            </div>

            {/* Prominent Sandbox Payment Simulator Button */}
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handleSimulateSuccess}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F5132] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0B3D26] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Simulate Successful UPI Payment</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] w-full rounded-xl border border-[#D6D3CD] bg-white px-4 py-2 text-sm font-semibold text-[#57534E] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
