import { useEffect, useState } from 'react';
import { CustomerPortal } from './components/CustomerPortal';
import { LoginScreen } from './components/LoginScreen';
import { SellerPortal } from './components/SellerPortal';
import { useTvaritaStore } from './store/tvaritaStore';
import type { ActiveSession } from './types';

const SESSION_KEY = 'tvarita_active_session_v1';

function loadSession(): ActiveSession {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSession;
    if (
      parsed &&
      ((parsed.role === 'customer' &&
        (parsed.customerId === 'rohan' || parsed.customerId === 'riya')) ||
        (parsed.role === 'seller' &&
          (parsed.shopId === 'sri-lakshmi-tiffins' ||
            parsed.shopId === 'ramesh-fresh-kirana')))
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const store = useTvaritaStore();
  const [session, setSession] = useState<ActiveSession>(() => loadSession());

  useEffect(() => {
    try {
      if (session) {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [session]);

  if (!session) {
    return (
      <LoginScreen
        state={store.state}
        onSelectSession={(next) => setSession(next)}
        onResetDemoData={store.resetDemoData}
      />
    );
  }

  if (session.role === 'customer') {
    return (
      <CustomerPortal
        customerId={session.customerId}
        state={store.state}
        onPlaceOrder={store.placeOrder}
        onSettleKhataViaUpi={store.settleKhataViaUpi}
        onPayRevivalPenaltyViaUpi={store.payRevivalPenaltyViaUpi}
        onSwitchAccount={() => setSession(null)}
      />
    );
  }

  return (
    <SellerPortal
      shopId={session.shopId}
      state={store.state}
      onStartPreparing={store.startPreparingOrder}
      onMarkServed={store.markOrderServed}
      onMarkNoShow={store.markOrderNoShow}
      onSwitchAccount={() => setSession(null)}
    />
  );
}
