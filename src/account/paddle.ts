// Paddle.js (Paddle Billing v2), loaded only when someone opens the membership checkout.
import type { Billing } from './api';

interface PaddleEvent { name?: string; data?: { transaction_id?: string } }
interface PaddleJs {
  Environment: { set: (env: string) => void };
  Initialize: (o: { token: string; eventCallback?: (e: PaddleEvent) => void }) => void;
  Checkout: { open: (o: unknown) => void; close: () => void };
}
declare global { interface Window { Paddle?: PaddleJs } }

const listeners = new Set<(e: PaddleEvent) => void>();
let ready: Promise<PaddleJs> | null = null;

function load(billing: Billing): Promise<PaddleJs> {
  ready ??= new Promise<PaddleJs>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.async = true;
    s.onload = () => {
      const P = window.Paddle;
      if (!P) { reject(new Error('Paddle did not load')); return; }
      if (billing.sandbox) P.Environment.set('sandbox');
      P.Initialize({ token: billing.clientToken!, eventCallback: (e) => listeners.forEach((f) => f(e)) });
      resolve(P);
    };
    s.onerror = () => { ready = null; reject(new Error('Paddle did not load')); };
    document.head.appendChild(s);
  });
  return ready;
}

/** Open the monthly membership checkout. Calls onPaid with the transaction id once the payment goes through. */
export async function openCheckout(billing: Billing, username: string, onPaid: (transactionId: string) => void, onClosed?: () => void) {
  const P = await load(billing);
  const listener = (e: PaddleEvent) => {
    if (e.name === 'checkout.completed' && e.data?.transaction_id) onPaid(e.data.transaction_id);
    if (e.name === 'checkout.closed') { listeners.delete(listener); onClosed?.(); }
  };
  listeners.add(listener);
  P.Checkout.open({
    items: [{ priceId: billing.priceId, quantity: 1 }],
    customData: { account: username },
    settings: { displayMode: 'overlay', theme: 'dark', allowLogout: false },
  });
}
