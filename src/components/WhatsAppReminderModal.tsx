import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Languages,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  buildDefaultWhatsAppReminder,
  formatDueDate,
  formatRupees,
} from '../data/seed';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { rewriteWhatsAppReminderWithGemini } from '../services/reminderRewriter';
import type { Customer, Shop } from '../types';

interface WhatsAppReminderModalProps {
  shop: Shop;
  customer: Customer;
  balance: number;
  dueDateIso: string | null;
  onClose: () => void;
}

const VOICE_LANGS = [
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'en-IN', label: 'English India (en-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
];

export function WhatsAppReminderModal({
  shop,
  customer,
  balance,
  dueDateIso,
  onClose,
}: WhatsAppReminderModalProps) {
  const defaultMessage = buildDefaultWhatsAppReminder({
    shop,
    customer,
    balance,
    dueDateIso,
  });

  const [message, setMessage] = useState(defaultMessage);
  const [customNoteInput, setCustomNoteInput] = useState('');
  const [speechLang, setSpeechLang] = useState(shop.speechLangCode);
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [lastAppliedNote, setLastAppliedNote] = useState<string | null>(null);

  const applyCustomNote = useCallback(
    async (noteText: string) => {
      const cleaned = noteText.trim();
      if (!cleaned) {
        setRewriteError('Please speak or type a custom note first.');
        return;
      }

      setIsRewriting(true);
      setRewriteError(null);

      try {
        const result = await rewriteWhatsAppReminderWithGemini({
          shop,
          customer,
          balance,
          dueDateIso,
          customNote: cleaned,
          currentMessage: message,
        });
        setMessage(result.rewrittenMessage);
        setLastAppliedNote(cleaned);
        setCustomNoteInput('');
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not rewrite reminder. Please try again.';
        setRewriteError(msg);
      } finally {
        setIsRewriting(false);
      }
    },
    [balance, customer, dueDateIso, message, shop]
  );

  const speech = useSpeechRecognition({
    lang: speechLang,
    onFinalResult: (finalTranscript) => {
      applyCustomNote(finalTranscript);
    },
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        speech.abortListening();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, speech.abortListening]);

  const handleVoiceToggle = () => {
    setRewriteError(null);
    if (speech.isListening) {
      speech.stopListening();
    } else {
      speech.startListening(speechLang);
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (speech.isListening) {
      speech.abortListening();
    }
    applyCustomNote(customNoteInput);
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-heading"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E4E4E0] bg-white shadow-xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EFEFEB] px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#15803D]">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>WhatsApp Khata Reminder</span>
            </div>
            <h2
              id="whatsapp-modal-heading"
              className="mt-1 font-display text-xl font-bold text-[#18181B]"
            >
              Remind {customer.name} ({customer.preferredLanguage})
            </h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              {shop.name} · Balance Due{' '}
              <span className="font-mono font-semibold tabular-nums text-[#18181B]">
                {formatRupees(balance)}
              </span>{' '}
              · Due {formatDueDate(dueDateIso)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              speech.abortListening();
              onClose();
            }}
            aria-label="Close WhatsApp reminder modal"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-[#E4E4E0] text-[#57534E] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Live WhatsApp Message Preview */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="whatsapp-message-preview"
                className="text-xs font-semibold text-[#18181B]"
              >
                Message Preview ({customer.preferredLanguage})
              </label>
              {lastAppliedNote && (
                <button
                  type="button"
                  onClick={() => {
                    setMessage(defaultMessage);
                    setLastAppliedNote(null);
                    setRewriteError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#57534E] hover:text-[#18181B]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset Default</span>
                </button>
              )}
            </div>

            <textarea
              id="whatsapp-message-preview"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#15803D]/25 bg-[#F0FDF4] p-4 text-sm leading-relaxed text-[#18181B] focus:border-[#15803D] focus:bg-white focus:outline-none"
            />

            {lastAppliedNote && (
              <p className="mt-1.5 text-xs text-[#0F5132]">
                Customized in {customer.preferredLanguage} using note: &ldquo;{lastAppliedNote}&rdquo;
              </p>
            )}
          </div>

          {/* Customize by Voice + Text Fallback */}
          <div className="rounded-xl border border-[#E4E4E0] bg-[#FAF9F7] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#18181B]">
                  Customize by Voice or Text
                </p>
                <p className="text-xs text-[#57534E]">
                  Speak or type in any language — rewritten naturally in{' '}
                  <span className="font-semibold text-[#18181B]">
                    {customer.preferredLanguage}
                  </span>
                  .
                </p>
              </div>

              <label className="flex items-center gap-1.5 text-xs text-[#57534E]">
                <Languages className="h-3.5 w-3.5 text-[#0F5132]" aria-hidden="true" />
                <span className="sr-only">Voice input language</span>
                <select
                  value={speechLang}
                  onChange={(e) => setSpeechLang(e.target.value)}
                  className="min-h-[36px] rounded-lg border border-[#D6D3CD] bg-white px-2.5 py-1 text-xs font-semibold text-[#18181B] focus:border-[#0F5132] focus:outline-none"
                >
                  {VOICE_LANGS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={isRewriting}
              onClick={handleVoiceToggle}
              className={`mt-3 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                speech.isListening
                  ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                  : 'bg-[#18181B] hover:bg-[#27272A]'
              }`}
            >
              {isRewriting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Rewriting reminder in {customer.preferredLanguage}...</span>
                </>
              ) : speech.isListening ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>Listening... Tap to Stop &amp; Rewrite</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Customize by Voice</span>
                </>
              )}
            </button>

            {(speech.isListening || speech.liveText) && (
              <div
                aria-live="polite"
                className="mt-2.5 rounded-lg border border-[#E4E4E0] bg-white px-3 py-2 text-xs text-[#18181B]"
              >
                <span className="font-semibold text-[#57534E]">
                  {speech.isListening ? 'Listening: ' : 'Heard: '}
                </span>
                <span>{speech.liveText || 'Speak your custom note...'}</span>
              </div>
            )}

            {speech.error && (
              <p role="alert" className="mt-2 text-xs font-medium text-[#B45309]">
                {speech.error}
              </p>
            )}

            {/* Text Fallback Input */}
            <form onSubmit={handleTextSubmit} className="mt-3 flex gap-2">
              <input
                type="text"
                value={customNoteInput}
                disabled={isRewriting}
                onChange={(e) => setCustomNoteInput(e.target.value)}
                placeholder='Or type a note (e.g. "Tell him he can pay by Sunday")'
                aria-label="Type custom reminder note"
                className="min-h-[44px] flex-1 rounded-xl border border-[#D6D3CD] bg-white px-3.5 py-2 text-xs text-[#18181B] placeholder:text-[#78716C] focus:border-[#0F5132] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isRewriting || !customNoteInput.trim()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0F5132] bg-[#F0F9F4] px-3.5 py-2 text-xs font-semibold text-[#0F5132] transition-colors hover:bg-[#E1F3E8] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rewrite</span>
              </button>
            </form>

            {/* Quick Voice/Text Sample Notes */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-[#57534E]">
              <span>Quick note:</span>
              {[
                'Tell him he can pay by Sunday',
                'Please clear before Friday evening',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isRewriting}
                  onClick={() => setCustomNoteInput(sample)}
                  className="rounded-md border border-[#E4E4E0] bg-white px-2 py-1 text-[11px] font-medium text-[#18181B] transition-colors hover:border-[#0F5132]"
                >
                  {sample}
                </button>
              ))}
            </div>

            {rewriteError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{rewriteError}</span>
              </div>
            )}
          </div>

          {/* Primary Action: Green Send via WhatsApp */}
          <div className="flex flex-col-reverse gap-3 border-t border-[#EFEFEB] pt-4 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={() => {
                speech.abortListening();
                onClose();
              }}
              className="min-h-[48px] rounded-xl border border-[#D6D3CD] bg-white px-5 py-2.5 text-sm font-semibold text-[#18181B] transition-colors hover:bg-[#F4F4F0]"
            >
              Close
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#15803D] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Send via WhatsApp</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
