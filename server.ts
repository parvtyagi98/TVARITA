import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
    );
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
          'Concise English summary combining any existing special instructions with newly mentioned customizations (e.g. less oil, extra chutney, strong coffee, less sugar, fresh bread). Empty string if none.',
      },
      sellerTranslation: {
        type: Type.STRING,
        description:
          'Natural, polite, idiomatic translation of the COMPLETE order (existing items merged with newly added items, with exact final combined quantities) and all combined special instructions written in the seller preferred language and native script (e.g., Kannada script for Kannada, Devanagari for Hindi).',
      },
      detectedLanguage: {
        type: Type.STRING,
        description: 'Detected language of the customer utterance (e.g. Hindi, Hinglish, English, Kannada, Tamil).',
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/parse-order', async (req, res) => {
    try {
      const body = req.body as Partial<ParseOrderRequestBody>;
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
3. In "sellerTranslation", write the COMPLETE combined order (existing quantities + newly added quantities summed together, e.g., if existing had 2 Masala Dosa and new utterance asks for 1 more Masala Dosa, translate 3 Masala Dosa) plus all combined special instructions naturally in ${sellerLanguage}.`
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

      // Deterministic merge of existing items + newly parsed items so arithmetic is always 100% exact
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

      res.json({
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
  });

  app.post('/api/rewrite-reminder', async (req, res) => {
    try {
      const body = req.body as Partial<{
        shopName: string;
        upiId: string;
        customerName: string;
        customerLanguage: string;
        balance: number;
        dueDateText: string;
        upiLink: string;
        customNote: string;
        currentMessage: string;
      }>;

      const customNote = typeof body.customNote === 'string' ? body.customNote.trim() : '';
      const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
      const customerName =
        typeof body.customerName === 'string' ? body.customerName.trim() : '';
      const customerLanguage =
        typeof body.customerLanguage === 'string' ? body.customerLanguage.trim() : 'English';
      const balance = Number(body.balance) || 0;
      const dueDateText =
        typeof body.dueDateText === 'string' ? body.dueDateText.trim() : '';
      const upiId = typeof body.upiId === 'string' ? body.upiId.trim() : '';
      const upiLink = typeof body.upiLink === 'string' ? body.upiLink.trim() : '';

      if (!customNote) {
        res.status(400).json({ error: 'Please speak or type a custom note to apply.' });
        return;
      }
      if (!shopName || !customerName || balance <= 0) {
        res.status(400).json({ error: 'Invalid reminder details provided.' });
        return;
      }

      const systemInstruction = `You are TVARITA, helping Indian neighborhood tiffin centers and kirana shopkeepers send warm, polite, natural WhatsApp Khata payment reminders.
Rewrite the COMPLETE WhatsApp payment reminder naturally in the customer's preferred language (${customerLanguage}) using its native script (Devanagari script for Hindi, crisp natural English for English, Kannada script for Kannada).
Rules:
1. Incorporate the shopkeeper's custom spoken/typed note naturally and respectfully (even if the note was spoken in Kannada, Hindi, Hinglish, English, or another Indian language).
2. Always include the shop name (${shopName}), the exact balance due (₹${balance.toLocaleString('en-IN')}), the due date context (${dueDateText} — or updated timing if the seller's custom note specifies a new day/extension like Sunday), the UPI ID (${upiId}), and include the exact UPI payment link verbatim on its own line.
3. Keep the message concise, friendly, and ready to send directly on WhatsApp.`;

      const prompt = `Shop Name: ${shopName}
Customer Name: ${customerName}
Customer Preferred Language: ${customerLanguage}
Exact Balance Due: ₹${balance.toLocaleString('en-IN')}
Original Due Date: ${dueDateText}
UPI ID: ${upiId}
UPI Payment Link (preserve verbatim): ${upiLink}

Seller's Custom Note (may be in any language):
"${customNote}"

Return JSON with "rewrittenMessage" containing the complete WhatsApp message in ${customerLanguage}.`;

      const ai = getGenAIClient();
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          rewrittenMessage: {
            type: Type.STRING,
            description:
              'Complete, polite WhatsApp payment reminder rewritten naturally in the customer preferred language including shop name, exact rupee balance, due date/note, UPI ID, and verbatim UPI link.',
          },
        },
        required: ['rewrittenMessage'],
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
          throw new Error('Model returned an empty reminder response.');
        }
        const parsed = JSON.parse(rawText) as { rewrittenMessage?: string };
        return {
          rewrittenMessage: (parsed.rewrittenMessage ?? '').trim(),
          modelUsed: model,
        };
      };

      let result: { rewrittenMessage: string; modelUsed: string };
      try {
        result = await callModel(PRIMARY_MODEL);
      } catch (err) {
        if (isModelNotFoundError(err)) {
          result = await callModel(FALLBACK_MODEL);
        } else {
          throw err;
        }
      }

      if (!result.rewrittenMessage) {
        res.status(502).json({ error: 'Could not generate reminder text. Please try again.' });
        return;
      }

      res.json(result);
    } catch (error: unknown) {
      const err = error as { status?: number; message?: string };
      const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
      const message =
        err?.message || 'Failed to customize WhatsApp reminder with Gemini. Please try again.';
      console.error('Error in /api/rewrite-reminder:', error);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`TVARITA server running at http://0.0.0.0:${port}`);
  });
}

startServer();
