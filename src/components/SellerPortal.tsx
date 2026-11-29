import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  LogOut,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import {
  CUSTOMER_LIST,
  CUSTOMERS,
  formatDueDate,
  formatRupees,
  getCreditTier,
  SHOPS,
} from '../data/seed';
import type { CustomerId, OrderStatus, ShopId, TvaritaState } from '../types';
import { ShopImage } from './ShopImage';
import { WhatsAppReminderModal } from './WhatsAppReminderModal';

interface SellerPortalProps {
  shopId: ShopId;
  state: TvaritaState;
  onStartPreparing: (orderId: string) => void;
  onMarkServed: (orderId: string) => void;
  onMarkNoShow: (orderId: string) => void;
  onSwitchAccount: () => void;
}

type SellerTab = 'live-orders' | 'khata-ledger';
type OrderFilter = 'active' | 'history' | 'all';

function getStatusStyles(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]';
    case 'Preparing':
      return 'border-[#0369A1]/30 bg-[#E0F2FE] text-[#075985]';
    case 'Served':
      return 'border-[#0F5132]/30 bg-[#E6F4EC] text-[#0F5132]';
    case 'No-Show':
      return 'border-[#B91C1C]/30 bg-[#FEE2E2] text-[#991B1B]';
  }
}

export function SellerPortal({
  shopId,
  state,
  onStartPreparing,
  onMarkServed,
  onMarkNoShow,
  onSwitchAccount,
}: SellerPortalProps) {
  const shop = SHOPS[shopId];
  const [activeTab, setActiveTab] = useState<SellerTab>('live-orders');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [expandedOriginals, setExpandedOriginals] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [reminderCustomerId, setReminderCustomerId] = useState<CustomerId | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3200);
  };

  const toggleOriginalText = (orderId: string) => {
    setExpandedOriginals((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const shopOrders = state.orders.filter((o) => o.shopId === shopId);
  const pendingCount = shopOrders.filter((o) => o.status === 'Pending').length;
  const preparingCount = shopOrders.filter((o) => o.status === 'Preparing').length;
  const activeCount = pendingCount + preparingCount;
  const totalOutstanding =
    state.khata[shopId].rohan.balance + state.khata[shopId].riya.balance;

  const filteredOrders = shopOrders.filter((order) => {
    if (orderFilter === 'active') {
      return order.status === 'Pending' || order.status === 'Preparing';
    }
    if (orderFilter === 'history') {
      return order.status === 'Served' || order.status === 'No-Show';
    }
    return true;
  });

  const shopKhataEntries = state.khataEntries.filter((e) => e.shopId === shopId);

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B]">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 border-b border-[#E4E4E0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0">
            TVARITA
          </span>

          <nav
            aria-label="Seller portal navigation"
            className="flex items-center gap-5 text-sm font-medium sm:gap-8"
          >
            <button
              type="button"
              onClick={() => setActiveTab('live-orders')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'live-orders'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Live Orders{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('khata-ledger')}
              className={`min-h-[44px] whitespace-nowrap shrink-0 border-b-2 px-1 transition-colors ${
                activeTab === 'khata-ledger'
                  ? 'border-[#0F5132] font-semibold text-[#0F5132]'
                  : 'border-transparent text-[#57534E] hover:text-[#18181B]'
              }`}
            >
              Customer Khata Ledger
            </button>
          </nav>

          <button
            type="button"
            onClick={onSwitchAccount}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#E4E4E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#F4F4F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Switch Account</span>
            <span className="sm:hidden">Switch</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Seller Shop Overview Banner */}
        <section className="overflow-hidden rounded-2xl border border-[#E4E4E0] bg-white">
          <div className="grid grid-cols-1 items-stretch md:grid-cols-12">
            <div className="h-40 overflow-hidden md:col-span-4 md:h-auto">
              <ShopImage shop={shop} className="h-full w-full" />
            </div>

            <div className="flex flex-col justify-between p-6 md:col-span-8">
              <div>
                <p className="text-xs font-medium text-[#57534E]">
                  Seller Portal · {shop.category} · Preferred Language:{' '}
                  <span className="font-semibold text-[#0F5132]">
                    {shop.preferredLanguage}
                  </span>
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
                  {shop.name}
                </h1>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-[#EFEFEB] border-t border-[#EFEFEB] pt-4">
                <div className="pr-4">
                  <p className="text-xs text-[#57534E]">Pending</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B45309]">
                    {pendingCount}
                  </p>
                </div>
                <div className="px-4">
                  <p className="text-xs text-[#57534E]">Preparing</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#075985]">
                    {preparingCount}
                  </p>
                </div>
                <div className="pl-4">
                  <p className="text-xs text-[#57534E]">Total Khata Due</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#18181B]">
                    {formatRupees(totalOutstanding)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Two-Tab Segmented Switcher for quick mobile/desktop access */}
        <div
          role="tablist"
          aria-label="Seller dashboard views"
          className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-[#E4E4E0] bg-[#EFEFEB] p-1 sm:inline-flex"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'live-orders'}
            onClick={() => setActiveTab('live-orders')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-5 py-2 text-sm font-semibold transition-all duration-150 ${
              activeTab === 'live-orders'
                ? 'bg-white text-[#0F5132] shadow-xs'
                : 'text-[#57534E] hover:text-[#18181B]'
            }`}
          >
            Live Orders{activeCount > 0 ? ` (${activeCount})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'khata-ledger'}
            onClick={() => setActiveTab('khata-ledger')}
            className={`min-h-[44px] whitespace-nowrap rounded-lg px-5 py-2 text-sm font-semibold transition-all duration-150 ${
              activeTab === 'khata-ledger'
                ? 'bg-white text-[#0F5132] shadow-xs'
                : 'text-[#57534E] hover:text-[#18181B]'
            }`}
          >
            Customer Khata Ledger
          </button>
        </div>

        {toastMessage && (
          <div
            role="status"
            className="mt-5 flex items-center gap-2 rounded-xl border border-[#0F5132]/30 bg-[#F0F9F4] px-4 py-3 text-sm font-medium text-[#0F5132]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* TAB 1: Live Orders & Translated Tickets */}
        {activeTab === 'live-orders' && (
          <section aria-labelledby="live-orders-heading" className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2
                  id="live-orders-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Live Orders · {shop.preferredLanguage} Tickets
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  Incoming pre-orders automatically translated into {shop.preferredLanguage}.
                </p>
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-[#E4E4E0] bg-[#EFEFEB] p-1">
                {(
                  [
                    { id: 'all', label: `All (${shopOrders.length})` },
                    { id: 'active', label: `Active (${activeCount})` },
                    { id: 'history', label: 'Served / No-Show' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrderFilter(tab.id)}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      orderFilter === tab.id
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E4E4E0] bg-white px-6 py-12 text-center">
                <p className="text-base font-semibold text-[#18181B]">
                  No {orderFilter === 'active' ? 'active ' : ''}orders yet for {shop.name}
                </p>
                <p className="mt-1 text-sm text-[#57534E]">
                  Place a voice or text pre-order from the Customer Portal as Rohan or Riya to see translated tickets appear here in real time.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {filteredOrders.map((order) => {
                  const customer = CUSTOMERS[order.customerId];
                  const customerStrikes = state.strikes[order.customerId] ?? 0;
                  const isSuspended = customerStrikes >= 3;
                  const isActiveOrder =
                    order.status === 'Pending' || order.status === 'Preparing';
                  const showOriginal = Boolean(expandedOriginals[order.id]);

                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl border border-[#E4E4E0] bg-white p-6"
                    >
                      {/* Header Row: Customer Name, Credit Tier, Strikes, Status & Total ₹ */}
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFEFEB] pb-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-display text-lg font-bold text-[#18181B]">
                              {customer.name}
                            </h3>
                            <span className="inline-flex items-center rounded-md border border-[#0F5132]/25 bg-[#F0F9F4] px-2.5 py-0.5 text-xs font-semibold text-[#0F5132]">
                              {order.creditTierLabel}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                isSuspended
                                  ? 'border-[#B91C1C]/35 bg-[#FEE2E2] text-[#991B1B]'
                                  : customerStrikes > 0
                                    ? 'border-[#D97706]/35 bg-[#FEF3C7] text-[#92400E]'
                                    : 'border-[#E4E4E0] bg-[#FAF9F7] text-[#57534E]'
                              }`}
                            >
                              Strikes: {customerStrikes}/3
                              {isSuspended ? ' · Suspended' : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                            <span className="font-mono font-semibold text-[#18181B]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Placed{' '}
                              {new Date(order.createdAt).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {order.status === 'Served' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[#0F5132]">
                                  Added to Khata · Due {formatDueDate(order.dueDateIso)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${getStatusStyles(
                              order.status
                            )}`}
                          >
                            {order.status}
                          </span>
                          <p className="font-mono text-2xl font-bold tabular-nums text-[#18181B]">
                            {formatRupees(order.totalAmount)}
                          </p>
                        </div>
                      </div>

                      {/* Prominent Translated Ticket in Seller's Preferred Language */}
                      <div className="mt-4 rounded-xl border border-[#0F5132]/20 bg-[#F0F9F4] p-4">
                        <p className="text-xs font-semibold text-[#0F5132]">
                          Auto-Translated Order ({shop.preferredLanguage})
                        </p>
                        <p className="mt-1.5 text-lg font-semibold leading-relaxed text-[#18181B]">
                          {order.sellerTranslation}
                        </p>
                      </div>

                      {/* Structured Itemized List */}
                      <div className="mt-4 divide-y divide-[#EFEFEB]">
                        {order.items.map((item) => (
                          <div
                            key={item.menuItemId}
                            className="flex items-center justify-between py-2 text-sm"
                          >
                            <span className="text-[#18181B]">
                              <span className="font-mono font-semibold tabular-nums">
                                {item.quantity}×
                              </span>{' '}
                              {item.name}
                            </span>
                            <span className="font-mono tabular-nums text-[#57534E]">
                              {formatRupees(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.specialInstructions && (
                        <p className="mt-3 text-xs text-[#57534E]">
                          <span className="font-semibold text-[#18181B]">
                            Special Instructions:
                          </span>{' '}
                          {order.specialInstructions}
                        </p>
                      )}

                      {/* Toggle for Original Customer Text */}
                      {order.rawTranscripts.length > 0 && (
                        <div className="mt-3 border-t border-[#EFEFEB] pt-3">
                          <button
                            type="button"
                            onClick={() => toggleOriginalText(order.id)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#57534E] transition-colors hover:text-[#18181B]"
                          >
                            {showOriginal ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {showOriginal
                                ? 'Hide original customer text'
                                : `Show original customer text (${customer.preferredLanguage})`}
                            </span>
                          </button>

                          {showOriginal && (
                            <p className="mt-2 rounded-lg bg-[#FAF9F7] px-3.5 py-2.5 text-xs italic text-[#57534E]">
                              &ldquo;{order.rawTranscripts.join(' + ')}&rdquo;
                            </p>
                          )}
                        </div>
                      )}

                      {/* 3 Seller Action Buttons on Active Orders */}
                      {isActiveOrder && (
                        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#EFEFEB] pt-4 sm:grid-cols-3">
                          <button
                            type="button"
                            disabled={order.status === 'Preparing'}
                            onClick={() => {
                              onStartPreparing(order.id);
                              showToast(
                                `${order.orderNumber} for ${customer.name} is now Preparing`
                              );
                            }}
                            className={`inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                              order.status === 'Preparing'
                                ? 'cursor-default border-[#0369A1]/30 bg-[#E0F2FE] text-[#075985]'
                                : 'border-[#18181B] bg-white text-[#18181B] hover:bg-[#18181B] hover:text-white'
                            }`}
                          >
                            <ChefHat className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {order.status === 'Preparing'
                                ? 'Preparing'
                                : 'Start Preparing'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onMarkServed(order.id);
                              const tier = getCreditTier(shopId, order.customerId);
                              showToast(
                                `Marked Served — Added ${formatRupees(
                                  order.totalAmount
                                )} to ${customer.name}'s Khata (${tier.dueRuleDescription})`
                              );
                            }}
                            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3D26]"
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Mark Served</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onMarkNoShow(order.id);
                              const nextStrike = Math.min(3, customerStrikes + 1);
                              showToast(
                                nextStrike >= 3
                                  ? `Marked No-Show — ${customer.name} reached 3/3 strikes (Account Suspended)`
                                  : `Marked No-Show — ${customer.name} now at ${nextStrike}/3 strikes`
                              );
                            }}
                            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#B91C1C]/40 bg-[#FEF2F2] px-4 py-2.5 text-sm font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Mark No-Show</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: Customer Khata Ledger */}
        {activeTab === 'khata-ledger' && (
          <div className="mt-6 space-y-6">
            <section
              aria-labelledby="seller-khata-table-heading"
              className="rounded-2xl border border-[#E4E4E0] bg-white p-6"
            >
              <div className="border-b border-[#EFEFEB] pb-4">
                <h2
                  id="seller-khata-table-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Customer Khata Ledger · {shop.name}
                </h2>
                <p className="mt-0.5 text-sm text-[#57534E]">
                  Balances, tier due dates, and no-show strikes update immediately when orders are marked Served or No-Show.
                </p>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[740px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E4E0] text-xs font-semibold text-[#57534E]">
                      <th className="py-3 pr-4">Customer Name</th>
                      <th className="py-3 pr-4">Credit Tier</th>
                      <th className="py-3 pr-4 text-right">Balance Due (₹)</th>
                      <th className="py-3 pr-4">Due Date</th>
                      <th className="py-3 pr-4 text-right">Strikes</th>
                      <th className="py-3 text-right">Reminder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEB]">
                    {CUSTOMER_LIST.map((customer) => {
                      const khata = state.khata[shopId][customer.id];
                      const tier = getCreditTier(shopId, customer.id);
                      const strikes = state.strikes[customer.id] ?? 0;
                      const isSuspended = strikes >= 3;

                      return (
                        <tr key={customer.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-4 pr-4">
                            <div className="font-semibold text-[#18181B]">
                              {customer.name}
                            </div>
                            <div className="mt-0.5 text-xs text-[#57534E]">
                              {customer.preferredLanguage}
                              {isSuspended && (
                                <span className="ml-2 font-semibold text-[#B91C1C]">
                                  · Account Suspended
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-4 pr-4">
                            <span className="inline-flex items-center rounded-md border border-[#0F5132]/25 bg-[#F0F9F4] px-2.5 py-0.5 text-xs font-semibold text-[#0F5132]">
                              {tier.label}
                            </span>
                            <div className="mt-1 text-xs text-[#57534E]">
                              {tier.dueRuleDescription}
                            </div>
                          </td>

                          <td className="py-4 pr-4 text-right font-mono text-base font-bold tabular-nums text-[#18181B]">
                            {formatRupees(khata.balance)}
                          </td>

                          <td className="py-4 pr-4 text-sm text-[#18181B]">
                            {khata.balance > 0 ? (
                              <span className="font-medium">
                                {formatDueDate(khata.activeDueDateIso)}
                              </span>
                            ) : (
                              <span className="text-[#78716C]">No due balance</span>
                            )}
                          </td>

                          <td className="py-4 pr-4 text-right">
                            <div className="inline-flex flex-col items-end">
                              <span
                                className={`font-mono text-sm font-bold tabular-nums ${
                                  isSuspended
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
                                  isSuspended
                                    ? 'text-[#B91C1C]'
                                    : strikes > 0
                                      ? 'text-[#B45309]'
                                      : 'text-[#0F5132]'
                                }`}
                              >
                                {isSuspended
                                  ? 'Suspended'
                                  : strikes > 0
                                    ? 'Warning'
                                    : 'Active'}
                              </span>
                            </div>
                          </td>

                          <td className="py-4 text-right">
                            {khata.balance > 0 ? (
                              <button
                                type="button"
                                onClick={() => setReminderCustomerId(customer.id)}
                                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>WhatsApp Reminder</span>
                              </button>
                            ) : (
                              <span className="text-xs text-[#78716C]">Settled</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Recent Khata Entries Log */}
            <section className="rounded-2xl border border-[#E4E4E0] bg-white p-6">
              <div className="flex items-center justify-between border-b border-[#EFEFEB] pb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#18181B]">
                    Khata Activity Log
                  </h3>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    Automatic ledger entries created whenever an order is marked Served.
                  </p>
                </div>
                {CUSTOMER_LIST.some((c) => (state.strikes[c.id] ?? 0) >= 3) && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Suspended account present</span>
                  </span>
                )}
              </div>

              {shopKhataEntries.length === 0 ? (
                <p className="mt-4 text-sm text-[#57534E]">
                  No Khata entries recorded yet at {shop.name}. Mark an order as Served in Live Orders to log its debit entry.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E4E4E0] text-xs font-semibold text-[#57534E]">
                        <th className="py-2.5 pr-4">Date &amp; Time</th>
                        <th className="py-2.5 pr-4">Customer</th>
                        <th className="py-2.5 pr-4">Details</th>
                        <th className="py-2.5 pr-4">Due Date</th>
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
                          <td className="py-3 pr-4 font-semibold text-[#18181B]">
                            {CUSTOMERS[entry.customerId].name}
                          </td>
                          <td className="py-3 pr-4 text-[#57534E]">{entry.note}</td>
                          <td className="py-3 pr-4 text-xs text-[#57534E]">
                            {entry.dueDateIso ? formatDueDate(entry.dueDateIso) : '—'}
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
          </div>
        )}
      </main>

      {reminderCustomerId && state.khata[shopId][reminderCustomerId].balance > 0 && (
        <WhatsAppReminderModal
          shop={shop}
          customer={CUSTOMERS[reminderCustomerId]}
          balance={state.khata[shopId][reminderCustomerId].balance}
          dueDateIso={state.khata[shopId][reminderCustomerId].activeDueDateIso}
          onClose={() => setReminderCustomerId(null)}
        />
      )}
    </div>
  );
}
