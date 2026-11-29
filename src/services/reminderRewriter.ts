import type { Customer, Shop } from '../types';
import { buildUpiPaymentUri, formatDueDate } from '../data/seed';

export async function rewriteWhatsAppReminderWithGemini(params: {
  shop: Shop;
  customer: Customer;
  balance: number;
  dueDateIso: string | null;
  customNote: string;
  currentMessage: string;
}): Promise<{ rewrittenMessage: string; modelUsed?: string }> {
  const { shop, customer, balance, dueDateIso, customNote, currentMessage } = params;
  const dueDateText = formatDueDate(dueDateIso);
  const upiLink = buildUpiPaymentUri({
    upiId: shop.upiId,
    payeeName: shop.name,
    amount: balance,
    note: `${shop.name} Khata Settlement - ${customer.name}`,
  });

  const response = await fetch('/api/rewrite-reminder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      shopName: shop.name,
      upiId: shop.upiId,
      customerName: customer.name,
      customerLanguage: customer.preferredLanguage,
      balance,
      dueDateText,
      upiLink,
      customNote,
      currentMessage,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    rewrittenMessage?: string;
    modelUsed?: string;
    error?: string;
  };

  if (!response.ok || !payload.rewrittenMessage) {
    throw new Error(
      payload.error || 'Could not customize the reminder. Please try again.'
    );
  }

  return {
    rewrittenMessage: payload.rewrittenMessage,
    modelUsed: payload.modelUsed,
  };
}
