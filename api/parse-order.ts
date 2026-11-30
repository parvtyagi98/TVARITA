import { GoogleGenAI, Type } from '@google/genai';

const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

interface MenuItemInput {
  id: string;
  name: string;
  price: number;
}

interface ExistingItemInput {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

interface ParseOrderRequestBody {
  text: string;
  shopName: string;
  sellerLanguage: string;
  menu: MenuItemInput[];
  existingDraft?: {
    items: ExistingItemInput[];
    specialInstructions: string;
  } | null;
}

interface GeminiParsedPayload {
  addedItems: Array<{
    menuItemId: string;
    quantity: number;
  }>;
  mergedSpecialInstructions: string;
  sellerTranslation: string;
  detectedLanguage: string;
  unmatchedNotes: string;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Vercel Environment Variables.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as Record<string, unknown>;
  const status = record.status ?? record.code;
  const message = String(record.message ?? '');
  return (
    status === 404 ||
    message.includes('NOT_FOUND') ||
    message.includes('404') ||
    message.toLowerCase().includes('is not found')
  );
}

async function generateStructuredOrder(
  ai: GoogleGenAI,
  prompt: string,
  systemInstruction: string
): Promise<{ parsed: GeminiParsedPayload; modelUsed: string }> {
  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      addedItems: {
        type: Type.ARRAY,
        description:
          'Items newly requested in the latest customer utterance matched strictly to menuItemId from the provided menu.',
        items: {
          type: Type.OBJECT,
          properties: {
            menuItemId: {
              type: Type.STRING,
              description: 'Exact id from the provided shop menu list.',
            },
            quantity: {
              type: Type.INTEGER,
              description: 'Positive integer quantity requested in the new utterance.',
            },
          },
          required: ['menuItemId', 'quantity'],
        },
      },
      mergedSpecialInstructions: {
        type: Type.STRING,
        description:
          'Concise English summary combining any existing special instructions with newly mentioned customizations. Empty string if none.',
      },
      sellerTranslation: {
        type: Type.STRING,
        description:
          'Natural, polite, idiomatic translation of the COMPLETE order (existing items merged with newly added items, with exact final combined quantities) and all combined special instructions written in the seller preferred language and native script.',
      },
      detectedLanguage: {
        type: Type.STRING,
        description: 'Detected language of the customer utterance.',
      },
      unmatchedNotes: {
        type: Type.STRING,
        description:
          'If the customer mentioned an item not on the shop menu, briefly note it here; otherwise empty string.',
      },
    },
    required: [
      'addedItems',
      'mergedSpecialInstructions',
      'sellerTranslation',
      'detectedLanguage',
      'unmatchedNotes',
    ],
  };

  const callModel = async (model: string) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });
    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Model returned an empty response.');
    }
    const parsed = JSON.parse(rawText) as GeminiParsedPayload;
    return { parsed, modelUsed: model };
  };

  try {
    return await callModel(PRIMARY_MODEL);
  } catch (err) {
    if (isModelNotFoundError(err)) {
      return await callModel(FALLBACK_MODEL);
    }
    throw err;
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const body = (rawBody ?? {}) as Partial<ParseOrderRequestBody>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
    const sellerLanguage =
      typeof body.sellerLanguage === 'string' ? body.sellerLanguage.trim() : 'English';
    const menu = Array.isArray(body.menu) ? body.menu : [];
    const existingDraft = body.existingDraft ?? null;

    if (!text) {
      res.status(400).json({ error: 'Please speak or type your order first.' });
      return;
    }
    if (!shopName || menu.length === 0) {
      res.status(400).json({ error: 'Invalid shop menu provided.' });
      return;
    }

    const menuById = new Map<string, MenuItemInput>();
    for (const item of menu) {
      if (item && typeof item.id === 'string' && typeof item.name === 'string') {
        menuById.set(item.id, {
          id: item.id,
          name: item.name,
          price: Number(item.price) || 0,
        });
      }
    }

    const menuLines = menu
      .map((m) => `- id: "${m.id}" | name: "${m.name}" | price: ₹${m.price}`)
      .join('\n');

    const isAppendMode = Boolean(
      existingDraft && Array.isArray(existingDraft.items) && existingDraft.items.length > 0
    );

    const existingSection = isAppendMode
      ? `EXISTING DRAFT ORDER (already confirmed in draft — KEEP all these items and ADD new quantities to them):
${existingDraft!.items
  .map((item) => `- id: "${item.menuItemId}" | name: "${item.name}" | currentQty: ${item.quantity}`)
  .join('\n')}
Existing Special Instructions: "${existingDraft!.specialInstructions || 'None'}"

IMPORTANT FOR ADD-MORE MODE:
1. In "addedItems", return ONLY the items & quantities mentioned in the NEW customer utterance below (do NOT repeat existing items unless the customer asks for more of them).
2. In "mergedSpecialInstructions", combine the existing special instructions with any new instructions cleanly.
3. In "sellerTranslation", write the COMPLETE combined order (existing quantities + newly added quantities summed together) plus all combined special instructions naturally in ${sellerLanguage}.`
      : `This is a brand new order. Extract all requested items from the customer utterance into "addedItems", capture any special instructions in "mergedSpecialInstructions", and write the natural translation of the order + instructions in ${sellerLanguage} in "sellerTranslation".`;

    const systemInstruction = `You are TVARITA, an accurate multilingual order parser for Indian neighborhood tiffin centers and kirana stores.
You understand Hindi, Hinglish, English, Kannada, Kanglish, Tamil, Telugu, Marathi, Gujarati, Bengali, and mixed Indian colloquial speech (e.g., "do", "ek aur", "ek kilo", "packet", "bhaiya", "anna", "dosa kam tel", "extra chutney", "strong coffee", "doodh", "anda", "atta").
Match items strictly to the provided shop menu IDs. Never invent items or menu IDs that do not exist in the menu.
Always write "sellerTranslation" in natural, respectful spoken/written ${sellerLanguage} using its native script (Kannada script for Kannada, Devanagari script for Hindi, clear English for English), including exact item quantities and all special instructions.`;

    const prompt = `Shop: ${shopName}
Seller Preferred Language: ${sellerLanguage}

SHOP MENU:
${menuLines}

${existingSection}

NEW CUSTOMER UTTERANCE:
"${text}"

Return valid JSON strictly matching the schema.`;

    const ai = getGenAIClient();
    const { parsed, modelUsed } = await generateStructuredOrder(
      ai,
      prompt,
      systemInstruction
    );

    const mergedQuantities = new Map<string, number>();
    const orderOfIds: string[] = [];

    if (isAppendMode && existingDraft) {
      for (const existing of existingDraft.items) {
        if (menuById.has(existing.menuItemId) && existing.quantity > 0) {
          const prev = mergedQuantities.get(existing.menuItemId) ?? 0;
          if (prev === 0) orderOfIds.push(existing.menuItemId);
          mergedQuantities.set(existing.menuItemId, prev + Math.floor(existing.quantity));
        }
      }
    }

    let newlyAddedCount = 0;
    for (const added of parsed.addedItems ?? []) {
      if (!added || typeof added.menuItemId !== 'string') continue;
      const qty = Math.max(0, Math.round(Number(added.quantity) || 0));
      if (qty <= 0 || !menuById.has(added.menuItemId)) continue;
      const prev = mergedQuantities.get(added.menuItemId) ?? 0;
      if (prev === 0) orderOfIds.push(added.menuItemId);
      mergedQuantities.set(added.menuItemId, prev + qty);
      newlyAddedCount += qty;
    }

    const items = orderOfIds.map((id) => {
      const menuItem = menuById.get(id)!;
      const quantity = mergedQuantities.get(id) ?? 1;
      return {
        menuItemId: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity,
        subtotal: menuItem.price * quantity,
      };
    });

    const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);

    if (items.length === 0) {
      res.status(422).json({
        error:
          parsed.unmatchedNotes?.trim() ||
          `Couldn't match any items from ${shopName}'s menu. Please mention items from the menu above.`,
      });
      return;
    }

    res.status(200).json({
      items,
      specialInstructions: (parsed.mergedSpecialInstructions ?? '').trim(),
      totalAmount,
      sellerTranslation: (parsed.sellerTranslation ?? '').trim(),
      detectedLanguage: (parsed.detectedLanguage ?? '').trim(),
      unmatchedNotes: (parsed.unmatchedNotes ?? '').trim(),
      newlyAddedCount,
      modelUsed,
    });
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
    const message =
      err?.message || 'Failed to parse order with Gemini. Please try again.';
    console.error('Error in /api/parse-order:', error);
    res.status(status).json({ error: message });
  }
}
