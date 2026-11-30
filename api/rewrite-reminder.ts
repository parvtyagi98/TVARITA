import { GoogleGenAI, Type } from '@google/genai';

const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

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

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const body = (rawBody ?? {}) as Partial<{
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

    res.status(200).json(result);
  } catch (error: unknown) {
    const err = error as { status?: number; message?: string };
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
    const message =
      err?.message || 'Failed to customize WhatsApp reminder with Gemini. Please try again.';
    console.error('Error in /api/rewrite-reminder:', error);
    res.status(status).json({ error: message });
  }
}
