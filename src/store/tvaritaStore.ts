import { useCallback, useEffect, useState } from 'react';
import {
  calculateDueDateIso,
  createInitialState,
  getCreditTier,
  SHOPS,
} from '../data/seed';
import type {
  CustomerId,
  KhataEntry,
  Order,
  OrderDraft,
  OrderStatus,
  ShopId,
  TvaritaState,
} from '../types';

const STORAGE_KEY = 'tvarita_shared_state_v1';
const SYNC_EVENT = 'tvarita-state-sync';

function normalizeOrderStatus(rawStatus: unknown): OrderStatus {
  if (
    rawStatus === 'Pending' ||
    rawStatus === 'Preparing' ||
    rawStatus === 'Served' ||
    rawStatus === 'No-Show'
  ) {
    return rawStatus;
  }
  if (rawStatus === 'Completed') return 'Served';
  if (rawStatus === 'Ready') return 'Preparing';
  if (rawStatus === 'Cancelled') return 'No-Show';
  return 'Pending';
}

function loadStateFromStorage(): TvaritaState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<TvaritaState>;
    const initial = createInitialState();
    const normalizedOrders = Array.isArray(parsed.orders)
      ? parsed.orders.map((order) => ({
          ...order,
          status: normalizeOrderStatus(order.status),
        }))
      : initial.orders;

    return {
      orders: normalizedOrders,
      khata: {
        'sri-lakshmi-tiffins': {
          rohan:
            parsed.khata?.['sri-lakshmi-tiffins']?.rohan ??
            initial.khata['sri-lakshmi-tiffins'].rohan,
          riya:
            parsed.khata?.['sri-lakshmi-tiffins']?.riya ??
            initial.khata['sri-lakshmi-tiffins'].riya,
        },
        'ramesh-fresh-kirana': {
          rohan:
            parsed.khata?.['ramesh-fresh-kirana']?.rohan ??
            initial.khata['ramesh-fresh-kirana'].rohan,
          riya:
            parsed.khata?.['ramesh-fresh-kirana']?.riya ??
            initial.khata['ramesh-fresh-kirana'].riya,
        },
      },
      khataEntries: Array.isArray(parsed.khataEntries)
        ? parsed.khataEntries
        : initial.khataEntries,
      strikes: {
        rohan:
          typeof parsed.strikes?.rohan === 'number'
            ? Math.max(0, Math.min(3, parsed.strikes.rohan))
            : initial.strikes.rohan,
        riya:
          typeof parsed.strikes?.riya === 'number'
            ? Math.max(0, Math.min(3, parsed.strikes.riya))
            : initial.strikes.riya,
      },
      nextOrderSeq:
        typeof parsed.nextOrderSeq === 'number'
          ? parsed.nextOrderSeq
          : initial.nextOrderSeq,
    };
  } catch {
    return createInitialState();
  }
}

function persistState(state: TvaritaState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isCustomerSuspended(state: TvaritaState, customerId: CustomerId): boolean {
  return (state.strikes[customerId] ?? 0) >= 3;
}

export function useTvaritaStore() {
  const [state, setState] = useState<TvaritaState>(() => loadStateFromStorage());

  useEffect(() => {
    const syncFromStorage = () => {
      setState(loadStateFromStorage());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        syncFromStorage();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(SYNC_EVENT, syncFromStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(SYNC_EVENT, syncFromStorage);
    };
  }, []);

  const updateState = useCallback((updater: (prev: TvaritaState) => TvaritaState) => {
    const latest = loadStateFromStorage();
    const next = updater(latest);
    persistState(next);
    setState(next);
  }, []);

  const placeOrder = useCallback(
    (draft: OrderDraft, customerId: CustomerId): Order | null => {
      const latest = loadStateFromStorage();
      if ((latest.strikes[customerId] ?? 0) >= 3) {
        return null;
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const tier = getCreditTier(draft.shopId, customerId);
      const dueDateIso = calculateDueDateIso(draft.shopId, customerId, now);

      let createdOrder: Order | null = null;

      updateState((prev) => {
        if ((prev.strikes[customerId] ?? 0) >= 3) {
          return prev;
        }
        const orderNumber = `TV-${prev.nextOrderSeq}`;
        createdOrder = {
          id: generateId('ord'),
          orderNumber,
          shopId: draft.shopId,
          customerId,
          items: draft.items,
          specialInstructions: draft.specialInstructions,
          totalAmount: draft.totalAmount,
          sellerTranslation: draft.sellerTranslation,
          rawTranscripts: draft.rawTranscripts,
          status: 'Pending',
          creditTierLabel: tier.label,
          dueDateIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        return {
          ...prev,
          orders: [createdOrder, ...prev.orders],
          nextOrderSeq: prev.nextOrderSeq + 1,
        };
      });

      return createdOrder;
    },
    [updateState]
  );

  const startPreparingOrder = useCallback(
    (orderId: string) => {
      const nowIso = new Date().toISOString();
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((order) =>
          order.id === orderId && order.status === 'Pending'
            ? { ...order, status: 'Preparing', updatedAt: nowIso }
            : order
        ),
      }));
    },
    [updateState]
  );

  const markOrderServed = useCallback(
    (orderId: string) => {
      const now = new Date();
      const nowIso = now.toISOString();

      updateState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        if (!target || target.status === 'Served' || target.status === 'No-Show') {
          return prev;
        }

        const currentKhata = prev.khata[target.shopId][target.customerId];
        const nextBalance = currentKhata.balance + target.totalAmount;
        const dueDateIso = calculateDueDateIso(target.shopId, target.customerId, now);

        const entry: KhataEntry = {
          id: generateId('kh'),
          shopId: target.shopId,
          customerId: target.customerId,
          type: 'debit',
          amount: target.totalAmount,
          note: `Order ${target.orderNumber} Served (${target.items
            .map((i) => `${i.quantity}× ${i.name}`)
            .join(', ')})`,
          orderId: target.id,
          dueDateIso,
          createdAt: nowIso,
        };

        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? { ...o, status: 'Served', dueDateIso, updatedAt: nowIso }
              : o
          ),
          khata: {
            ...prev.khata,
            [target.shopId]: {
              ...prev.khata[target.shopId],
              [target.customerId]: {
                balance: nextBalance,
                activeDueDateIso: dueDateIso,
              },
            },
          },
          khataEntries: [entry, ...prev.khataEntries],
        };
      });
    },
    [updateState]
  );

  const markOrderNoShow = useCallback(
    (orderId: string) => {
      const nowIso = new Date().toISOString();

      updateState((prev) => {
        const target = prev.orders.find((o) => o.id === orderId);
        if (!target || target.status === 'No-Show' || target.status === 'Served') {
          return prev;
        }

        const nextStrikes = Math.min(3, (prev.strikes[target.customerId] ?? 0) + 1);

        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId ? { ...o, status: 'No-Show', updatedAt: nowIso } : o
          ),
          strikes: {
            ...prev.strikes,
            [target.customerId]: nextStrikes,
          },
        };
      });
    },
    [updateState]
  );

  const recordKhataPayment = useCallback(
    (shopId: ShopId, customerId: CustomerId, amount: number, note?: string) => {
      const cleanAmount = Math.max(0, Math.round(amount));
      if (cleanAmount <= 0) return;
      const nowIso = new Date().toISOString();

      updateState((prev) => {
        const current = prev.khata[shopId][customerId];
        const appliedAmount = Math.min(current.balance, cleanAmount);
        if (appliedAmount <= 0) return prev;
        const nextBalance = Math.max(0, current.balance - appliedAmount);

        const entry: KhataEntry = {
          id: generateId('kh'),
          shopId,
          customerId,
          type: 'credit',
          amount: appliedAmount,
          note: note?.trim() || `Payment received at ${SHOPS[shopId].name}`,
          createdAt: nowIso,
        };

        return {
          ...prev,
          khata: {
            ...prev.khata,
            [shopId]: {
              ...prev.khata[shopId],
              [customerId]: {
                balance: nextBalance,
                activeDueDateIso: nextBalance === 0 ? null : current.activeDueDateIso,
              },
            },
          },
          khataEntries: [entry, ...prev.khataEntries],
        };
      });
    },
    [updateState]
  );

  const settleKhataViaUpi = useCallback(
    (shopId: ShopId, customerId: CustomerId, utrNumber: string) => {
      const nowIso = new Date().toISOString();

      updateState((prev) => {
        const current = prev.khata[shopId][customerId];
        if (current.balance <= 0) return prev;

        const entry: KhataEntry = {
          id: generateId('kh'),
          shopId,
          customerId,
          type: 'credit',
          amount: current.balance,
          note: `UPI Khata Settlement (UTR: ${utrNumber})`,
          createdAt: nowIso,
        };

        return {
          ...prev,
          khata: {
            ...prev.khata,
            [shopId]: {
              ...prev.khata[shopId],
              [customerId]: {
                balance: 0,
                activeDueDateIso: null,
              },
            },
          },
          khataEntries: [entry, ...prev.khataEntries],
        };
      });
    },
    [updateState]
  );

  const payRevivalPenaltyViaUpi = useCallback(
    (customerId: CustomerId, shopId: ShopId, utrNumber: string) => {
      const nowIso = new Date().toISOString();

      updateState((prev) => {
        const entry: KhataEntry = {
          id: generateId('kh'),
          shopId,
          customerId,
          type: 'credit',
          amount: 50,
          note: `₹50 Revival Penalty Paid via UPI — Strikes Reset 0/3 (UTR: ${utrNumber})`,
          createdAt: nowIso,
        };

        return {
          ...prev,
          strikes: {
            ...prev.strikes,
            [customerId]: 0,
          },
          khataEntries: [entry, ...prev.khataEntries],
        };
      });
    },
    [updateState]
  );

  const adjustStrike = useCallback(
    (customerId: CustomerId, delta: 1 | -1) => {
      updateState((prev) => ({
        ...prev,
        strikes: {
          ...prev.strikes,
          [customerId]: Math.max(
            0,
            Math.min(3, (prev.strikes[customerId] ?? 0) + delta)
          ),
        },
      }));
    },
    [updateState]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState();
    persistState(fresh);
    setState(fresh);
  }, []);

  return {
    state,
    placeOrder,
    startPreparingOrder,
    markOrderServed,
    markOrderNoShow,
    recordKhataPayment,
    settleKhataViaUpi,
    payRevivalPenaltyViaUpi,
    adjustStrike,
    resetDemoData,
  };
}
