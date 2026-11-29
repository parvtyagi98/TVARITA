import type { OrderDraft, OrderItem, Shop } from '../types';

export interface ParseOrderResponse {
  items: OrderItem[];
  specialInstructions: string;
  totalAmount: number;
  sellerTranslation: string;
  detectedLanguage?: string;
  unmatchedNotes?: string;
  newlyAddedCount?: number;
  modelUsed?: string;
}

export async function parseOrderWithGemini(params: {
  text: string;
  shop: Shop;
  existingDraft?: OrderDraft | null;
}): Promise<OrderDraft> {
  const { text, shop, existingDraft } = params;

  const response = await fetch('/api/parse-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      shopName: shop.name,
      sellerLanguage: shop.preferredLanguage,
      menu: shop.menu.map((m) => ({ id: m.id, name: m.name, price: m.price })),
      existingDraft: existingDraft
        ? {
            items: existingDraft.items.map((item) => ({
              menuItemId: item.menuItemId,
              name: item.name,
              price: item.price,
              quantity: item.quantity,
            })),
            specialInstructions: existingDraft.specialInstructions,
          }
        : null,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<ParseOrderResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error || 'Could not understand the order. Please try again.'
    );
  }

  return {
    shopId: shop.id,
    items: payload.items ?? [],
    specialInstructions: payload.specialInstructions ?? '',
    totalAmount: payload.totalAmount ?? 0,
    sellerTranslation: payload.sellerTranslation ?? '',
    detectedLanguage: payload.detectedLanguage,
    rawTranscripts: [...(existingDraft?.rawTranscripts ?? []), text.trim()],
    unmatchedNotes: payload.unmatchedNotes,
  };
}
