import { useState } from 'react';
import { ArrowRight, RotateCcw, Store, User } from 'lucide-react';
import {
  CUSTOMER_LIST,
  formatRupees,
  getCreditTier,
  SHOP_LIST,
} from '../data/seed';
import type { ActiveSession, TvaritaState } from '../types';
import { ShopImage } from './ShopImage';

interface LoginScreenProps {
  state: TvaritaState;
  onSelectSession: (session: NonNullable<ActiveSession>) => void;
  onResetDemoData: () => void;
}

export function LoginScreen({
  state,
  onSelectSession,
  onResetDemoData,
}: LoginScreenProps) {
  const [resetMessage, setResetMessage] = useState(false);

  const handleReset = () => {
    onResetDemoData();
    setResetMessage(true);
    window.setTimeout(() => setResetMessage(false), 3200);
  };

  return (
    <div className="min-h-screen bg-[#F8F8F6] text-[#18181B]">
      {/* Crisp Top Header */}
      <header className="border-b border-[#E4E4E0] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-lg font-bold tracking-tight text-[#18181B] sm:text-xl">
            TVARITA <span className="font-normal text-[#78716C]">—</span>{' '}
            <span className="font-semibold text-[#0F5132]">
              Voice Pre-Order &amp; Shared Khata
            </span>
          </h1>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D6D3CD] bg-white px-4 py-2 text-sm font-medium text-[#18181B] transition-colors hover:border-[#B91C1C]/40 hover:bg-[#FEF2F2] hover:text-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Intro */}
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-[#0F5132]">
            1-Click Demo Access · Real-Time Shared Local Storage
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#18181B] sm:text-4xl">
            Choose a portal to begin ordering or managing khata.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#57534E]">
            Speak or type orders in any Indian language. Orders translate automatically into
            each shopkeeper&apos;s preferred script and sync immediately across portals.
          </p>
        </div>

        {resetMessage && (
          <div
            role="status"
            className="mt-6 rounded-xl border border-[#0F5132]/25 bg-[#F0F9F4] px-4 py-3 text-sm font-medium text-[#0F5132]"
          >
            Demo data reset: all Khata balances set to ₹0, orders cleared, and customer strikes reset to 0/3.
          </div>
        )}

        {/* Two Portal Sections */}
        <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2">
          {/* Customer Portal Section */}
          <section
            aria-labelledby="customer-portal-heading"
            className="flex flex-col rounded-2xl border border-[#E4E4E0] bg-white p-6 sm:p-8"
          >
            <div className="flex items-center justify-between border-b border-[#EFEFEB] pb-4">
              <div>
                <h3
                  id="customer-portal-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Customer Portal
                </h3>
                <p className="mt-1 text-sm text-[#57534E]">
                  Voice pre-order in your language &amp; track shared khata
                </p>
              </div>
              <User className="h-5 w-5 shrink-0 text-[#0F5132]" aria-hidden="true" />
            </div>

            <div className="mt-6 flex flex-1 flex-col gap-4">
              {CUSTOMER_LIST.map((customer) => {
                const tiffinBalance =
                  state.khata['sri-lakshmi-tiffins'][customer.id].balance;
                const kiranaBalance =
                  state.khata['ramesh-fresh-kirana'][customer.id].balance;
                const totalBalance = tiffinBalance + kiranaBalance;
                const strikes = state.strikes[customer.id] ?? 0;
                const tiffinTier = getCreditTier('sri-lakshmi-tiffins', customer.id);
                const kiranaTier = getCreditTier('ramesh-fresh-kirana', customer.id);

                return (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() =>
                      onSelectSession({ role: 'customer', customerId: customer.id })
                    }
                    className="group flex min-h-[120px] w-full flex-col justify-between rounded-xl border border-[#E4E4E0] bg-[#FAF9F7] p-5 text-left transition-all duration-150 hover:border-[#0F5132] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132]"
                  >
                    <div className="flex w-full items-start justify-between gap-4">
                      <div>
                        <span className="font-display text-lg font-bold text-[#18181B] group-hover:text-[#0F5132]">
                          {customer.name}
                        </span>
                        <p className="mt-1 text-sm text-[#57534E]">
                          Preferred Language:{' '}
                          <span className="font-semibold text-[#18181B]">
                            {customer.preferredLanguage}
                          </span>
                        </p>
                      </div>

                      <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F5132] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors group-hover:bg-[#0B3D26]">
                        <span>Enter</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#EAEAE5] pt-3 text-xs text-[#57534E]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>Tiffins: {tiffinTier.shortLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kirana: {kiranaTier.shortLabel}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="font-semibold text-[#18181B]">
                          Khata {formatRupees(totalBalance)}
                        </span>
                        <span aria-hidden="true" className="text-[#A8A29E]">
                          /
                        </span>
                        <span
                          className={
                            strikes >= 3
                              ? 'font-semibold text-[#B91C1C]'
                              : strikes > 0
                                ? 'font-semibold text-[#B45309]'
                                : 'text-[#57534E]'
                          }
                        >
                          Strikes {strikes}/3{strikes >= 3 ? ' · Suspended' : ''}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Seller Portal Section */}
          <section
            aria-labelledby="seller-portal-heading"
            className="flex flex-col rounded-2xl border border-[#E4E4E0] bg-white p-6 sm:p-8"
          >
            <div className="flex items-center justify-between border-b border-[#EFEFEB] pb-4">
              <div>
                <h3
                  id="seller-portal-heading"
                  className="font-display text-xl font-bold text-[#18181B]"
                >
                  Seller Portal
                </h3>
                <p className="mt-1 text-sm text-[#57534E]">
                  Receive translated orders &amp; manage customer khata
                </p>
              </div>
              <Store className="h-5 w-5 shrink-0 text-[#0F5132]" aria-hidden="true" />
            </div>

            <div className="mt-6 flex flex-1 flex-col gap-4">
              {SHOP_LIST.map((shop) => {
                const pendingCount = state.orders.filter(
                  (o) =>
                    o.shopId === shop.id &&
                    (o.status === 'Pending' || o.status === 'Preparing')
                ).length;
                const shopReceivable =
                  state.khata[shop.id].rohan.balance +
                  state.khata[shop.id].riya.balance;

                return (
                  <button
                    key={shop.id}
                    type="button"
                    onClick={() =>
                      onSelectSession({ role: 'seller', shopId: shop.id })
                    }
                    className="group flex w-full flex-col overflow-hidden rounded-xl border border-[#E4E4E0] bg-[#FAF9F7] text-left transition-all duration-150 hover:border-[#0F5132] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] sm:flex-row"
                  >
                    <div className="h-36 w-full shrink-0 overflow-hidden sm:h-auto sm:w-40">
                      <ShopImage shop={shop} className="h-full w-full" />
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-display text-lg font-bold text-[#18181B] group-hover:text-[#0F5132]">
                            {shop.name}
                          </span>
                          <p className="mt-1 text-sm text-[#57534E]">
                            Preferred Language:{' '}
                            <span className="font-semibold text-[#18181B]">
                              {shop.preferredLanguage}
                            </span>
                          </p>
                        </div>

                        <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#18181B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors group-hover:bg-[#0F5132]">
                          <span>Open</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAEAE5] pt-3 text-xs text-[#57534E]">
                        <span>{shop.category} · {shop.menu.length} items</span>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span
                            className={
                              pendingCount > 0
                                ? 'font-semibold text-[#B45309]'
                                : 'text-[#57534E]'
                            }
                          >
                            {pendingCount} active
                          </span>
                          <span aria-hidden="true" className="text-[#A8A29E]">
                            /
                          </span>
                          <span className="font-semibold text-[#18181B]">
                            Due {formatRupees(shopReceivable)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
