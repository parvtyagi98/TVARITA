import type {
  CreditTier,
  Customer,
  CustomerId,
  Shop,
  ShopId,
  TvaritaState,
} from '../types';

export const SHOPS: Record<ShopId, Shop> = {
  'sri-lakshmi-tiffins': {
    id: 'sri-lakshmi-tiffins',
    name: 'Sri Lakshmi Tiffins',
    category: 'Tiffin Center',
    preferredLanguage: 'Kannada',
    speechLangCode: 'kn-IN',
    upiId: 'srilakshmitiffins@upi',
    tagline: 'Fresh morning tiffins & brass filter coffee',
    imageUrl: '/src/assets/images/sri_lakshmi_tiffins_1795986257223.jpg',
    menu: [
      { id: 'masala-dosa', name: 'Masala Dosa', price: 60, category: 'Tiffins' },
      { id: 'idli-vada', name: 'Idli Vada', price: 45, category: 'Tiffins' },
      { id: 'filter-coffee', name: 'Filter Coffee', price: 25, category: 'Beverages' },
      { id: 'pongal', name: 'Pongal', price: 50, category: 'Tiffins' },
      { id: 'upma', name: 'Upma', price: 40, category: 'Tiffins' },
    ],
  },
  'ramesh-fresh-kirana': {
    id: 'ramesh-fresh-kirana',
    name: 'Ramesh Fresh Kirana',
    category: 'Kirana Store',
    preferredLanguage: 'Hindi',
    speechLangCode: 'hi-IN',
    upiId: 'rameshfreshkirana@upi',
    tagline: 'Daily pantry staples, dairy & neighborhood khata',
    imageUrl: '/src/assets/images/ramesh_fresh_kirana_1795986257527.jpg',
    menu: [
      { id: 'toor-dal-1kg', name: 'Toor Dal 1kg', price: 160, category: 'Pulses' },
      { id: 'amul-milk-500ml', name: 'Amul Milk 500ml', price: 28, category: 'Dairy' },
      { id: 'aashirvaad-atta-5kg', name: 'Aashirvaad Atta 5kg', price: 240, category: 'Flour' },
      { id: 'eggs-6-pack', name: 'Eggs 6-pack', price: 48, category: 'Daily Essentials' },
      { id: 'bread', name: 'Bread', price: 45, category: 'Bakery' },
    ],
  },
};

export const SHOP_LIST: Shop[] = [
  SHOPS['sri-lakshmi-tiffins'],
  SHOPS['ramesh-fresh-kirana'],
];

export const CUSTOMERS: Record<CustomerId, Customer> = {
  rohan: {
    id: 'rohan',
    name: 'Rohan',
    preferredLanguage: 'Hindi',
    speechLangCode: 'hi-IN',
    neighborhood: 'Indiranagar 2nd Stage',
  },
  riya: {
    id: 'riya',
    name: 'Riya',
    preferredLanguage: 'English',
    speechLangCode: 'en-IN',
    neighborhood: 'HAL 2nd Stage',
  },
};

export const CUSTOMER_LIST: Customer[] = [CUSTOMERS.rohan, CUSTOMERS.riya];

export function getCreditTier(shopId: ShopId, customerId: CustomerId): CreditTier {
  if (shopId === 'sri-lakshmi-tiffins') {
    if (customerId === 'rohan') {
      return {
        label: 'Regular Member (Monthly)',
        shortLabel: 'Monthly Member',
        dueRuleDescription: 'End-of-Month due date',
        mode: 'end-of-month',
        windowDays: null,
      };
    }
    return {
      label: 'On-Demand Customer (5-Day)',
      shortLabel: '5-Day Credit',
      dueRuleDescription: '5-day credit window',
      mode: 'days',
      windowDays: 5,
    };
  }

  return {
    label: 'Kirana Khata (15-Day)',
    shortLabel: '15-Day Khata',
    dueRuleDescription: '15-day credit window',
    mode: 'days',
    windowDays: 15,
  };
}

export function calculateDueDateIso(
  shopId: ShopId,
  customerId: CustomerId,
  fromDate: Date = new Date()
): string {
  const tier = getCreditTier(shopId, customerId);
  if (tier.mode === 'end-of-month') {
    const endOfMonth = new Date(fromDate.getFullYear(), fromDate.getMonth() + 1, 0);
    return endOfMonth.toISOString().split('T')[0];
  }
  const target = new Date(fromDate);
  target.setDate(target.getDate() + (tier.windowDays ?? 5));
  return target.toISOString().split('T')[0];
}

export function formatDueDate(isoDate: string | null): string {
  if (!isoDate) return 'No due balance';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const { upiId, payeeName, amount, note } = params;
  const query = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: note,
  });
  return `upi://pay?${query.toString()}`;
}

export function buildDefaultWhatsAppReminder(params: {
  shop: Shop;
  customer: Customer;
  balance: number;
  dueDateIso: string | null;
}): string {
  const { shop, customer, balance, dueDateIso } = params;
  const dueDateText = formatDueDate(dueDateIso);
  const formattedBalance = formatRupees(balance);
  const upiLink = buildUpiPaymentUri({
    upiId: shop.upiId,
    payeeName: shop.name,
    amount: balance,
    note: `${shop.name} Khata Settlement - ${customer.name}`,
  });

  if (customer.preferredLanguage === 'Hindi') {
    return `नमस्ते ${customer.name} जी, ${shop.name} की ओर से सादर अनुरोध है। आपका खाता बकाया ${formattedBalance} है (देय तिथि: ${dueDateText})। कृपया समय पर भुगतान करने की कृपा करें।\n\nUPI भुगतान लिंक (${shop.upiId}):\n${upiLink}\n\nधन्यवाद — ${shop.name}`;
  }

  return `Hello ${customer.name}, this is a gentle reminder from ${shop.name}. Your current Khata balance due is ${formattedBalance} (Due Date: ${dueDateText}). Please settle at your convenience.\n\nPay via UPI (${shop.upiId}):\n${upiLink}\n\nThank you — ${shop.name}`;
}

export function createInitialState(): TvaritaState {
  return {
    orders: [],
    khata: {
      'sri-lakshmi-tiffins': {
        rohan: { balance: 0, activeDueDateIso: null },
        riya: { balance: 0, activeDueDateIso: null },
      },
      'ramesh-fresh-kirana': {
        rohan: { balance: 0, activeDueDateIso: null },
        riya: { balance: 0, activeDueDateIso: null },
      },
    },
    khataEntries: [],
    strikes: {
      rohan: 0,
      riya: 0,
    },
    nextOrderSeq: 101,
  };
}

export const VOICE_SAMPLE_PROMPTS: Record<ShopId, Array<{ label: string; text: string }>> = {
  'sri-lakshmi-tiffins': [
    {
      label: 'Hindi sample',
      text: 'Bhaiya do masala dosa aur ek filter coffee dena, kam tel aur extra chutney please',
    },
    {
      label: 'English sample',
      text: '1 Idli Vada and 2 Filter Coffee, make the coffee strong with less sugar',
    },
    {
      label: 'Add-on sample',
      text: 'Ek aur masala dosa aur ek pongal bhi add kar do',
    },
  ],
  'ramesh-fresh-kirana': [
    {
      label: 'Hindi sample',
      text: 'Ramesh bhaiya ek kilo toor dal aur do packet amul milk pack kar dena',
    },
    {
      label: 'English sample',
      text: '1 Aashirvaad Atta 5kg, 1 Eggs 6-pack, and 1 Bread — fresh brown bread if available',
    },
    {
      label: 'Add-on sample',
      text: 'Ek aur bread aur ek packet milk bhi jod do',
    },
  ],
};
