export type ShopId = 'sri-lakshmi-tiffins' | 'ramesh-fresh-kirana';
export type CustomerId = 'rohan' | 'riya';

export type LanguageName = 'Hindi' | 'English' | 'Kannada';

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  unit?: string;
  category: string;
}

export interface Shop {
  id: ShopId;
  name: string;
  category: 'Tiffin Center' | 'Kirana Store';
  preferredLanguage: LanguageName;
  speechLangCode: string;
  upiId: string;
  tagline: string;
  imageUrl: string;
  menu: MenuItem[];
}

export interface Customer {
  id: CustomerId;
  name: string;
  preferredLanguage: LanguageName;
  speechLangCode: string;
  neighborhood: string;
}

export interface CreditTier {
  label: string;
  shortLabel: string;
  dueRuleDescription: string;
  mode: 'end-of-month' | 'days';
  windowDays: number | null;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface OrderDraft {
  shopId: ShopId;
  items: OrderItem[];
  specialInstructions: string;
  totalAmount: number;
  sellerTranslation: string;
  detectedLanguage?: string;
  rawTranscripts: string[];
  unmatchedNotes?: string;
}

export type OrderStatus = 'Pending' | 'Preparing' | 'Served' | 'No-Show';

export interface Order {
  id: string;
  orderNumber: string;
  shopId: ShopId;
  customerId: CustomerId;
  items: OrderItem[];
  specialInstructions: string;
  totalAmount: number;
  sellerTranslation: string;
  rawTranscripts: string[];
  status: OrderStatus;
  creditTierLabel: string;
  dueDateIso: string;
  createdAt: string;
  updatedAt: string;
}

export interface KhataEntry {
  id: string;
  shopId: ShopId;
  customerId: CustomerId;
  type: 'debit' | 'credit';
  amount: number;
  note: string;
  orderId?: string;
  dueDateIso?: string;
  createdAt: string;
}

export interface CustomerShopKhata {
  balance: number;
  activeDueDateIso: string | null;
}

export interface TvaritaState {
  orders: Order[];
  khata: Record<ShopId, Record<CustomerId, CustomerShopKhata>>;
  khataEntries: KhataEntry[];
  strikes: Record<CustomerId, number>;
  nextOrderSeq: number;
}

export type ActiveSession =
  | { role: 'customer'; customerId: CustomerId }
  | { role: 'seller'; shopId: ShopId }
  | null;
