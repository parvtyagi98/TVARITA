import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  IndianRupee,
  Languages,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Send,
  X,
} from 'lucide-react';
import {
  CUSTOMERS,
  formatDueDate,
  formatRupees,
  getCreditTier,
  SHOP_LIST,
  SHOPS,
  VOICE_SAMPLE_PROMPTS,
} from '../data/seed';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { parseOrderWithGemini } from '../services/orderParser';
import type {
  CustomerId,
  Order,
  OrderDraft,
  ShopId,
  TvaritaState,
} from '../types';
import { ShopImage } from './ShopImage';
import { UpiCheckoutModal, type UpiCheckoutMode } from './UpiCheckoutModal';

interface CustomerPortalProps {
  customerId: CustomerId;
  state: TvaritaState;
  onPlaceOrder: (draft: OrderDraft, customerId: CustomerId) => Order | null;
  onSettleKhataViaUpi: (
    shopId: ShopId,
    customerId: CustomerId,
    utrNumber: string
  ) => void;
  onPayRevivalPenaltyViaUpi: (
    customerId: CustomerId,
    shopId: ShopId,
    utrNumber: string
  ) => void;
  onSwitchAccount: () => void;
}

type CustomerTab = 'order' | 'orders' | 'history' | 'khata';
type HistoryFilter = 'all' | 'Served' | 'No-Show';

const SPEECH_LANGUAGES = [
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'en-IN', label: 'English India (en-IN)' },
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
  { code: 'mr-IN', label: 'Marathi (mr-IN)' },
];

export function CustomerPortal({
  customerId,
  state,
  onPlaceOrder,
  onSettleKhataViaUpi,
  onPayRevivalPenaltyViaUpi,
  onSwitchAccount,
}: CustomerPortalProps) {
  const customer = CUSTOMERS[customerId];
  const [selectedShopId, setSelectedShopId] = useState<ShopId>('sri-lakshmi-tiffins');
  const [activeTab, setActiveTab] = useState<CustomerTab>('order');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [speechLang, setSpeechLang] = useState<string>(customer.speechLangCode);
  const [typedInput, setTypedInput] = useState('');
  const [draft, setDraft] = useState<OrderDraft | null>(null);
  const [isAddingMore, setIsAddingMore] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [placedOrderBanner, setPlacedOrderBanner] = useState<Order | null>(null);
  const [upiModal, setUpiModal] = useState<{
    mode: UpiCheckoutMode;
    amount: number;
  } | null>(null);

  const textInputRef = useRef<HTMLInputElement | null>(null);
  const draftRef = useRef<OrderDraft | null>(draft);
  const isAddingMoreRef = useRef(isAddingMore);
  const selectedShopRef = useRef(SHOPS[selectedShopId]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    isAddingMoreRef.current = isAddingMore;
  }, [isAddingMore]);

  useEffect(() => {
    selectedShopRef.current = SHOPS[selectedShopId];
  }, [selectedShopId]);

  const shop = SHOPS[selectedShopId];
  const khataInfo = state.khata[selectedShopId][customerId];
  const creditTier = getCreditTier(selectedShopId, customerId);
  const strikes = state.strikes[customerId] ?? 0;
  const isSuspended = strikes >= 3;

  const submitUtterance = useCallback(async (rawText: string) => {
    if (strikes >= 3) {
      setParseError(
        'Your account is suspended after 3 no-show strikes. Pay the ₹50 revival penalty to re-enable pre-ordering.'
      );
      return;
    }
    const cleaned = rawText.trim();
    if (!cleaned) {
      setParseError('Please speak or type what you would like to order.');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setPlacedOrderBanner(null);

    const activeDraft = isAddingMoreRef.current ? draftRef.current : null;
    const currentShop = selectedShopRef.current;

    try {
      const parsedDraft = await parseOrderWithGemini({
        text: cleaned,
        shop: currentShop,
        existingDraft: activeDraft,
      });
      setDraft(parsedDraft);
      setIsAddingMore(false);
      setTypedInput('');
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to parse order. Please try again.';
      setParseError(message);
    } finally {
      setIsParsing(false);
    }
  }, [strikes]);

  const speech = useSpeechRecognition({
    lang: speechLang,
    onFinalResult: (finalTranscript) => {
      submitUtterance(finalTranscript);
    },
  });

  useEffect(() => {
    if (isSuspended) {
      speech.abortListening();
      setIsAddingMore(false);
    }
  }, [isSuspended, speech.abortListening]);

  const handleShopSwitch = (nextShopId: ShopId) => {
    if (nextShopId === selectedShopId) return;
    speech.abortListening();
    speech.resetTranscript();
    isAddingMoreRef.current = false;
    draftRef.current = null;
    setSelectedShopId(nextShopId);
    setDraft(null);
    setIsAddingMore(false);
    setTypedInput('');
    setParseError(null);
    setPlacedOrderBanner(null);
  };

  const handleSpeakToggle = () => {
    if (isSuspended) return;
    setParseError(null);
    setPlacedOrderBanner(null);
    if (speech.isListening) {
      speech.stopListening();
    } else {
      speech.startListening(speechLang);
    }
  };

  const handleTextSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isSuspended) return;
    if (speech.isListening) {
      speech.abortListening();
    }
    submitUtterance(typedInput);
  };

  const handleCancelDraft = () => {
    speech.abortListening();
    speech.resetTranscript();
    isAddingMoreRef.current = false;
    draftRef.current = null;
    setDraft(null);
    setIsAddingMore(false);
    setTypedInput('');
    setParseError(null);
  };

  const handleAddMore = () => {
    if (isSuspended) return;
    isAddingMoreRef.current = true;
    setIsAddingMore(true);
    setParseError(null);
    setTypedInput('');
    speech.resetTranscript();
    if (speech.isSupported) {
      speech.startListening(speechLang);
    }
    window.setTimeout(() => {
      textInputRef.current?.focus();
    }, 60);
  };

  const handleConfirmOrder = () => {
    if (!draft || isSuspended) return;
    speech.abortListening();
    speech.resetTranscript();
    const created = onPlaceOrder(draft, customerId);
    if (!created) {
      setParseError(
        'Order blocked: your account is suspended after 3 no-show strikes.'
      );
      return;
    }
    isAddingMoreRef.current = false;
    draftRef.current = null;
    setDraft(null);
    setIsAddingMore(false);
    setTypedInput('');
    setParseError(null);
    setPlacedOrderBanner(created);
  };

  const customerOrders = state.orders.filter(
    (o) => o.customerId === customerId && o.shopId === selectedShopId
  );
  const allCustomerOrdersCount = state.orders.filter(
    (o) =>
      o.customerId === customerId &&
      o.shopId === selectedShopId &&
      (o.status === 'Pending' || o.status === 'Preparing')
  ).length;
  const pastHistoryOrders = state.orders
    .filter(
      (o) =>
        o.customerId === customerId &&
        (o.status === 'Served' || o.status === 'No-Show')
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    );
  const filteredHistoryOrders = pastHistoryOrders.filter((o) =>
    historyFilter === 'all' ? true : o.status === historyFilter
  );
  const shopKhataEntries = state.khataEntries.filter(
    (entry) => entry.customerId === customerId && entry.shopId === selectedShopId
  );

  const formatTimestamp = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}, ${d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  const strikeStatusText =
    strikes >= 3
      ? 'Suspended'
      : strikes === 2
        ? 'Final Warning'
        : strikes === 1
          ? '1 Strike Noted'
          : 'Good Standing';

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B]">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0">
            TVARITA
          </span>

          <nav
            aria-label="Customer portal navigation"
            className="flex items-center gap-3 overflow-x-auto text-sm font-medium sm:gap-6"
          >
            <button
              type="button"
              onClick={() => setActiveTab('order')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'order'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Voice Order
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'orders'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Orders{allCustomerOrdersCount > 0 ? ` (${allCustomerOrdersCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'history'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Order History{pastHistoryOrders.length > 0 ? ` (${pastHistoryOrders.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('khata')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'khata'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Khata
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              speech.abortListening();
              onSwitchAccount();
            }}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#E4E4E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#F4F4F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Switch Account</span>
            <span className="sm:hidden">Switch</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Customer Identity + Shop Switcher Row */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#57534E]">
              Customer Portal · Preferred Language: {customer.preferredLanguage}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
              Namaste, {customer.name}
            </h1>
          </div>

          {/* Interactive Shop Switcher */}
          <div
            role="tablist"
            aria-label="Select shop"
            className="grid grid-cols-2 gap-1 rounded-xl border border-[#E4E4E0] bg-[#EFEFEB] p-1 sm:inline-flex"
          >
            {SHOP_LIST.map((s) => {
              const active = s.id === selectedShopId;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleShopSwitch(s.id)}
                  className={`min-h-[44px] whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                    active
                      ? 'bg-white text-[#0F5132] shadow-xs'
                      : 'text-[#57534E] hover:text-[#18181B]'
                  }`}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Account & Khata Summary Strip (Single Elevation, Hairline Dividers) */}
        <section
          aria-label="Shop khata summary"
          className="mt-6 grid grid-cols-1 divide-y divide-[#E4E4E0] rounded-2xl border border-[#E4E4E0] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          <div className="flex flex-col justify-between gap-3 p-5">
            <div>
              <p className="text-xs font-medium text-[#57534E]">
                Khata Balance · {shop.name}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#18181B]">
                {formatRupees(khataInfo.balance)}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                {khataInfo.balance > 0
                  ? `Due by ${formatDueDate(khataInfo.activeDueDateIso)}`
                  : 'Settled — ₹0 due'}
              </p>
            </div>
            {khataInfo.balance > 0 && (
              <button
                type="button"
                onClick={() =>
                  setUpiModal({ mode: 'khata', amount: khataInfo.balance })
                }
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F5132] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0B3D26] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
              >
                <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pay Now via UPI</span>
              </button>
            )}
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#57534E]">Credit Tier</p>
            <p className="mt-1.5 text-base font-bold text-[#0F5132]">
              {creditTier.label}
            </p>
            <p className="mt-1 text-xs text-[#57534E]">
              {creditTier.dueRuleDescription}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#57534E]">No-Show Strikes</p>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span
                className={`font-mono text-2xl font-bold tabular-nums ${
                  strikes >= 3
                    ? 'text-[#B91C1C]'
                    : strikes > 0
                      ? 'text-[#B45309]'
                      : 'text-[#18181B]'
                }`}
              >
                {strikes}/3
              </span>
              <span
                className={`text-xs font-semibold ${
                  strikes >= 3
                    ? 'text-[#B91C1C]'
                    : strikes > 0
                      ? 'text-[#B45309]'
                      : 'text-[#0F5132]'
                }`}
              >
                {strikeStatusText}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              {isSuspended
                ? 'Account suspended — pre-ordering disabled'
                : 'Pick up pre-orders on time to keep 0/3'}
            </p>
          </div>
        </section>

        {/* Prominent 3-Strike Anti-Prank Account Suspended Banner */}
        {isSuspended && (
          <section
            role="alert"
            aria-labelledby="account-suspended-heading"
            className="mt-6 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-6"
          >
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3.5">
                <Ban
                  className="mt-0.5 h-6 w-6 shrink-0 text-[#B91C1C]"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="account-suspended-heading"
                    className="font-display text-lg font-bold text-[#991B1B] sm:text-xl"
                  >
                    Account Suspended (3 No-Show Strikes)
                  </h2>
                  <p className="mt-1 text-sm text-[#7F1D1D]">
                    You have reached 3/3 no-show strikes. Voice and text pre-ordering are
                    disabled until the ₹50 revival penalty is paid.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setUpiModal({ mode: 'revival', amount: 50 })}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#B91C1C] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
              >
                <IndianRupee className="h-4 w-4" aria-hidden="true" />
                <span>Pay ₹50 Revival Penalty via UPI</span>
              </button>
            </div>
          </section>
        )}

        {/* Order Tab */}
        {activeTab === 'order' && (
          <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Primary Focal Anchor: Voice Pre-Order & Confirmation Card */}
            <div className="space-y-6 lg:col-span-7">
              {placedOrderBanner && (
                <div
                  role="status"
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#0F5132]/30 bg-[#F0F9F4] p-5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#0F5132]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-display text-base font-bold text-[#0F5132]">
                        Order {placedOrderBanner.orderNumber} Placed — Status: Pending
                      </p>
                      <p className="mt-0.5 text-sm text-[#14532D]">
                        Sent to {shop.name} in {shop.preferredLanguage} · Total{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {formatRupees(placedOrderBanner.totalAmount)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B3D26]"
                  >
                    Track Order
                  </button>
                </div>
              )}

              {/* Voice Input Studio */}
              <section
                aria-labelledby="voice-order-heading"
                className="rounded-2xl border border-[#E4E4E0] bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      id="voice-order-heading"
                      className="font-display text-xl font-bold text-[#18181B]"
                    >
                      {isAddingMore
                        ? 'Add More Items to Your Order'
                        : `Pre-Order from ${shop.name}`}
                    </h2>
                    <p className="mt-0.5 text-sm text-[#57534E]">
                      Speak in any Indian language — auto-translated to{' '}
                      <span className="font-semibold text-[#18181B]">
                        {shop.preferredLanguage}
                      </span>{' '}
                      for the shopkeeper.
                    </p>
                  </div>

                  {/* Speech Recognition Language Picker */}
                  <label className="flex items-center gap-2 text-xs font-medium text-[#57534E]">
                    <Languages className="h-4 w-4 text-[#0F5132]" aria-hidden="true" />
                    <span className="sr-only">Voice recognition language</span>
                    <select
                      value={speechLang}
                      disabled={isSuspended}
                      onChange={(e) => setSpeechLang(e.target.value)}
                      className="min-h-[40px] rounded-lg border border-[#D6D3CD] bg-[#FAF9F7] px-3 py-1.5 text-xs font-semibold text-[#18181B] focus:border-[#0F5132] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {SPEECH_LANGUAGES.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Add-More Banner */}
                {isAddingMore && (
                  <div
                    role="status"
                    className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#0F5132]/30 bg-[#F0F9F4] px-4 py-3 text-sm font-semibold text-[#0F5132]"
                  >
                    <span>Listening for more items to add...</span>
                    <button
                      type="button"
                      onClick={() => {
                        speech.abortListening();
                        setIsAddingMore(false);
                      }}
                      className="min-h-[36px] whitespace-nowrap text-xs font-semibold text-[#57534E] underline underline-offset-2 hover:text-[#18181B]"
                    >
                      Done adding
                    </button>
                  </div>
                )}

                {/* Prominent Speak Order Button */}
                <div className="mt-5">
                  <button
                    type="button"
                    disabled={isParsing || isSuspended}
                    onClick={handleSpeakToggle}
                    className={`flex min-h-[60px] w-full items-center justify-center gap-3 rounded-xl px-6 py-4 text-base font-bold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] disabled:cursor-not-allowed disabled:opacity-50 ${
                      speech.isListening
                        ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                        : 'bg-[#0F5132] hover:bg-[#0B3D26] active:scale-[0.99]'
                    }`}
                  >
                    {isParsing ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Parsing order &amp; translating to {shop.preferredLanguage}...</span>
                      </>
                    ) : speech.isListening ? (
                      <>
                        <MicOff className="h-5 w-5" aria-hidden="true" />
                        <span>
                          {isAddingMore
                            ? 'Listening for more items... Tap to Stop & Add'
                            : 'Listening... Tap to Stop & Parse'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-5 w-5" aria-hidden="true" />
                        <span>
                          {isAddingMore ? 'Speak More Items to Add' : 'Speak Order'}
                        </span>
                      </>
                    )}
                  </button>

                  {/* Live Web Speech Transcription Box */}
                  {(speech.isListening || speech.liveText) && (
                    <div
                      aria-live="polite"
                      className="mt-3 rounded-xl border border-[#E4E4E0] bg-[#FAF9F7] px-4 py-3"
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
                        <span>
                          {speech.isListening
                            ? isAddingMore
                              ? 'Listening for more items to add...'
                              : 'Live Transcription'
                            : 'Captured Speech'}
                        </span>
                        {speech.isListening && (
                          <span className="font-mono text-[#B91C1C]">REC</span>
                        )}
                      </div>
                      <p className="mt-1 min-h-[1.5rem] text-sm font-medium text-[#18181B]">
                        {speech.liveText || (
                          <span className="text-[#78716C]">
                            Speak naturally, e.g. &ldquo;Do masala dosa aur ek filter coffee kam shakkar&rdquo;
                          </span>
                        )}
                      </p>
                    </div>
                  )}

                  {speech.error && (
                    <p
                      role="alert"
                      className="mt-2.5 text-xs font-medium text-[#B45309]"
                    >
                      {speech.error}
                    </p>
                  )}
                </div>

                {/* Fallback Text Box right below Speak Order */}
                <form onSubmit={handleTextSubmit} className="mt-5">
                  <label
                    htmlFor="order-text-fallback"
                    className="block text-sm font-semibold text-[#18181B]"
                  >
                    Or type your order in any language
                  </label>
                  <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      ref={textInputRef}
                      id="order-text-fallback"
                      type="text"
                      value={typedInput}
                      onChange={(e) => setTypedInput(e.target.value)}
                      disabled={isParsing || isSuspended}
                      placeholder={
                        isSuspended
                          ? 'Pre-ordering disabled while account is suspended (3/3 strikes)'
                          : isAddingMore
                            ? 'Type extra items or instructions to add (e.g. "ek aur masala dosa")'
                            : selectedShopId === 'sri-lakshmi-tiffins'
                              ? 'e.g. Do masala dosa, 1 filter coffee less sugar'
                              : 'e.g. Ek kilo toor dal aur do amul milk packet'
                      }
                      className="min-h-[48px] flex-1 rounded-xl border border-[#D6D3CD] bg-[#FAF9F7] px-4 py-3 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#0F5132] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={isParsing || isSuspended || !typedInput.trim()}
                      className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#18181B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isParsing ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>Submit</span>
                    </button>
                  </div>
                </form>

                {/* Quick Sample Phrases */}
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                  <span>Try a sample:</span>
                  {VOICE_SAMPLE_PROMPTS[selectedShopId].map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      disabled={isParsing || isSuspended}
                      onClick={() => {
                        setTypedInput(sample.text);
                        textInputRef.current?.focus();
                      }}
                      className="min-h-[32px] whitespace-nowrap rounded-lg border border-[#E4E4E0] bg-[#FAF9F7] px-2.5 py-1 text-xs font-medium text-[#18181B] transition-colors hover:border-[#0F5132] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>

                {parseError && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{parseError}</span>
                  </div>
                )}
              </section>

              {/* Order Confirmation Card */}
              {draft && (
                <section
                  aria-labelledby="order-confirmation-heading"
                  className="rounded-2xl border-2 border-[#0F5132] bg-white p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFEFEB] pb-4">
                    <div>
                      <h3
                        id="order-confirmation-heading"
                        className="font-display text-xl font-bold text-[#18181B]"
                      >
                        Order Confirmation
                      </h3>
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        {shop.name} · {creditTier.label}
                        {draft.detectedLanguage ? ` · Detected ${draft.detectedLanguage}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0F5132]">
                      Draft Ready
                    </span>
                  </div>

                  {/* Parsed Items List */}
                  <div className="mt-4 divide-y divide-[#EFEFEB]">
                    {draft.items.map((item) => (
                      <div
                        key={item.menuItemId}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#18181B]">
                            {item.name}
                          </p>
                          <p className="font-mono text-xs tabular-nums text-[#57534E]">
                            {item.quantity} × {formatRupees(item.price)}
                          </p>
                        </div>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[#18181B]">
                          {formatRupees(item.subtotal)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Special Instructions */}
                  {draft.specialInstructions && (
                    <div className="mt-4 rounded-xl bg-[#FAF9F7] px-4 py-3">
                      <p className="text-xs font-semibold text-[#57534E]">
                        Special Instructions
                      </p>
                      <p className="mt-1 text-sm text-[#18181B]">
                        {draft.specialInstructions}
                      </p>
                    </div>
                  )}

                  {draft.unmatchedNotes && (
                    <p className="mt-3 text-xs font-medium text-[#B45309]">
                      Note: {draft.unmatchedNotes}
                    </p>
                  )}

                  {/* Translated Preview for Seller */}
                  <div className="mt-4 rounded-xl border border-[#E4E4E0] bg-[#F8F8F6] px-4 py-3.5">
                    <p className="text-xs font-semibold text-[#0F5132]">
                      Seller Preview ({shop.preferredLanguage})
                    </p>
                    <p className="mt-1.5 text-base font-medium leading-relaxed text-[#18181B]">
                      {draft.sellerTranslation}
                    </p>
                  </div>

                  {/* Total Row */}
                  <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E0] pt-4">
                    <span className="text-sm font-semibold text-[#57534E]">
                      Total Amount
                    </span>
                    <span className="font-mono text-2xl font-bold tabular-nums text-[#18181B]">
                      {formatRupees(draft.totalAmount)}
                    </span>
                  </div>

                  {isSuspended && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      Account Suspended (3/3 strikes): New pre-orders are blocked until the ₹50 revival penalty is paid.
                    </div>
                  )}

                  {/* Required 3 Confirmation Buttons */}
                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={handleCancelDraft}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#D6D3CD] bg-white px-4 py-2.5 text-sm font-semibold text-[#18181B] transition-colors hover:border-[#B91C1C]/40 hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-50"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Cancel &amp; Retry</span>
                    </button>

                    <button
                      type="button"
                      disabled={isParsing || isSuspended}
                      onClick={handleAddMore}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#0F5132] bg-[#F0F9F4] px-4 py-2.5 text-sm font-semibold text-[#0F5132] transition-colors hover:bg-[#E1F3E8] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      <span>+ Add More</span>
                    </button>

                    <button
                      type="button"
                      disabled={isParsing || isSuspended}
                      onClick={handleConfirmOrder}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D26] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Confirm &amp; Place Order</span>
                    </button>
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Shop Card & Menu Reference */}
            <aside className="overflow-hidden rounded-2xl border border-[#E4E4E0] bg-white lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden">
                <ShopImage shop={shop} className="h-full w-full" />
              </div>

              <div className="p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[#18181B]">
                    {shop.name} Menu
                  </h3>
                  <span className="text-xs text-[#57534E]">
                    Seller: {shop.preferredLanguage}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#57534E]">{shop.tagline}</p>

                <ul className="mt-4 divide-y divide-[#EFEFEB]">
                  {shop.menu.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-3 text-sm"
                    >
                      <div>
                        <span className="font-medium text-[#18181B]">{item.name}</span>
                        <span className="ml-2 text-xs text-[#78716C]">
                          {item.category}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-[#18181B]">
                        {formatRupees(item.price)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        )}

        {/* My Orders Tab */}
        {activeTab === 'orders' && (
          <section
            aria-labelledby="customer-orders-heading"
            className="mt-6 rounded-2xl border border-[#E4E4E0] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEB] pb-4">
              <div>
                <h2
                  id="customer-orders-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  My Orders at {shop.name}
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  Live status synced directly with the shopkeeper&apos;s counter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('order')}
                className="min-h-[44px] whitespace-nowrap rounded-xl bg-[#0F5132] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D26]"
              >
                New Voice Order
              </button>
            </div>

            {customerOrders.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-base font-semibold text-[#18181B]">
                  No orders yet at {shop.name}
                </p>
                <p className="mt-1 text-sm text-[#57534E]">
                  Use Speak Order to place your first pre-order in any language.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#EFEFEB]">
                {customerOrders.map((order) => (
                  <article key={order.id} className="py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-mono font-bold text-[#18181B]">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true" className="text-[#A8A29E]">
                          ·
                        </span>
                        <span
                          className={`font-semibold ${
                            order.status === 'Served'
                              ? 'text-[#0F5132]'
                              : order.status === 'Preparing'
                                ? 'text-[#075985]'
                                : order.status === 'No-Show'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#B45309]'
                          }`}
                        >
                          {order.status === 'Served'
                            ? 'Served (Added to Khata)'
                            : order.status}
                        </span>
                        <span aria-hidden="true" className="text-[#A8A29E]">
                          ·
                        </span>
                        <span className="text-xs text-[#57534E]">
                          {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <span className="font-mono text-base font-bold tabular-nums text-[#18181B]">
                        {formatRupees(order.totalAmount)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm text-[#18181B]">
                      {order.items
                        .map((i) => `${i.quantity}× ${i.name}`)
                        .join(', ')}
                    </p>

                    {order.specialInstructions && (
                      <p className="mt-1 text-xs text-[#57534E]">
                        Instructions: {order.specialInstructions}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-[#57534E]">
                      Sent in {shop.preferredLanguage}:{' '}
                      <span className="font-medium text-[#18181B]">
                        {order.sellerTranslation}
                      </span>
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Order History Tab (All Past Completed & No-Show Orders) */}
        {activeTab === 'history' && (
          <section
            aria-labelledby="customer-order-history-heading"
            className="mt-6 rounded-2xl border border-[#E4E4E0] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFEFEB] pb-4">
              <div>
                <h2
                  id="customer-order-history-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Order History
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  All past completed (served) and no-show orders across shops with exact timestamps.
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[#E4E4E0] bg-[#EFEFEB] p-1">
                {(
                  [
                    { id: 'all', label: `All (${pastHistoryOrders.length})` },
                    {
                      id: 'Served',
                      label: `Completed (${pastHistoryOrders.filter((o) => o.status === 'Served').length})`,
                    },
                    {
                      id: 'No-Show',
                      label: `No-Show (${pastHistoryOrders.filter((o) => o.status === 'No-Show').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryFilter(tab.id)}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      historyFilter === tab.id
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistoryOrders.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-base font-semibold text-[#18181B]">
                  No past{' '}
                  {historyFilter === 'Served'
                    ? 'completed '
                    : historyFilter === 'No-Show'
                      ? 'no-show '
                      : ''}
                  orders yet
                </p>
                <p className="mt-1 text-sm text-[#57534E]">
                  Once a shopkeeper marks your order as Served or No-Show, it will appear here with its full timestamp record.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#EFEFEB]">
                {filteredHistoryOrders.map((order) => {
                  const orderShop = SHOPS[order.shopId];
                  const isServed = order.status === 'Served';

                  return (
                    <article key={order.id} className="py-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-mono font-bold text-[#18181B]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true" className="text-[#A8A29E]">
                              ·
                            </span>
                            <span className="font-semibold text-[#18181B]">
                              {orderShop.name}
                            </span>
                            <span aria-hidden="true" className="text-[#A8A29E]">
                              ·
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                isServed
                                  ? 'border-[#0F5132]/30 bg-[#E6F4EC] text-[#0F5132]'
                                  : 'border-[#B91C1C]/30 bg-[#FEE2E2] text-[#991B1B]'
                              }`}
                            >
                              {isServed ? 'Completed (Served)' : 'No-Show'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-[#57534E]">
                            <span>Ordered: {formatTimestamp(order.createdAt)}</span>
                            <span>
                              {isServed ? 'Served:' : 'Marked No-Show:'}{' '}
                              {formatTimestamp(order.updatedAt || order.createdAt)}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <span
                            className={`font-mono text-base font-bold tabular-nums ${
                              isServed ? 'text-[#18181B]' : 'text-[#78716C] line-through'
                            }`}
                          >
                            {formatRupees(order.totalAmount)}
                          </span>
                          <p
                            className={`mt-0.5 text-xs font-medium ${
                              isServed ? 'text-[#0F5132]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {isServed
                              ? `Added to Khata · Due ${formatDueDate(order.dueDateIso)}`
                              : 'Not billed · +1 Strike'}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-sm text-[#18181B]">
                        {order.items
                          .map((i) => `${i.quantity}× ${i.name}`)
                          .join(', ')}
                      </p>

                      {order.specialInstructions && (
                        <p className="mt-1 text-xs text-[#57534E]">
                          Instructions: {order.specialInstructions}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Shared Khata Tab */}
        {activeTab === 'khata' && (
          <section
            aria-labelledby="customer-khata-heading"
            className="mt-6 rounded-2xl border border-[#E4E4E0] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEFEB] pb-4">
              <div>
                <h2
                  id="customer-khata-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Shared Khata Ledger · {shop.name}
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  {creditTier.label} · {creditTier.dueRuleDescription}
                </p>
              </div>
              {khataInfo.balance > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setUpiModal({ mode: 'khata', amount: khataInfo.balance })
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#0F5132] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0B3D26]"
                >
                  <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  <span>Pay Now via UPI ({formatRupees(khataInfo.balance)})</span>
                </button>
              )}
            </div>

            {shopKhataEntries.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-base font-semibold text-[#18181B]">
                  No khata entries yet
                </p>
                <p className="mt-1 text-sm text-[#57534E]">
                  Completed orders and payments recorded by {shop.name} will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E4E0] text-xs font-semibold text-[#57534E]">
                      <th className="py-2.5 pr-4">Date &amp; Time</th>
                      <th className="py-2.5 pr-4">Description</th>
                      <th className="py-2.5 pr-4">Entry</th>
                      <th className="py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEB]">
                    {shopKhataEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 pr-4 font-mono text-xs tabular-nums text-[#57534E]">
                          {new Date(entry.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}{' '}
                          {new Date(entry.createdAt).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-3 pr-4 text-[#18181B]">{entry.note}</td>
                        <td className="py-3 pr-4 text-xs font-semibold">
                          <span
                            className={
                              entry.type === 'credit'
                                ? 'text-[#0F5132]'
                                : 'text-[#B45309]'
                            }
                          >
                            {entry.type === 'credit' ? 'Payment Paid' : 'Khata Debit'}
                          </span>
                        </td>
                        <td
                          className={`py-3 text-right font-mono font-semibold tabular-nums ${
                            entry.type === 'credit'
                              ? 'text-[#0F5132]'
                              : 'text-[#18181B]'
                          }`}
                        >
                          {entry.type === 'credit' ? '-' : '+'}
                          {formatRupees(entry.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {upiModal && (
        <UpiCheckoutModal
          mode={upiModal.mode}
          shop={shop}
          customerName={customer.name}
          amount={upiModal.amount}
          onConfirmSimulatedPayment={(utrNumber) => {
            if (upiModal.mode === 'revival') {
              onPayRevivalPenaltyViaUpi(customerId, selectedShopId, utrNumber);
            } else {
              onSettleKhataViaUpi(selectedShopId, customerId, utrNumber);
            }
          }}
          onClose={() => setUpiModal(null)}
        />
      )}
    </div>
  );
}
