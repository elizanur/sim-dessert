export type OrderType = "PO" | "Stand";
export type PaymentMethod = "QRIS" | "Transfer Bank" | "Cash";
export type PaymentStatus = "Menunggu Pembayaran" | "Lunas";
export type OrderStatus = "Menunggu Konfirmasi" | "Diproses" | "Siap Diambil" | "Selesai";
export type StockStatus = "Aman" | "Menipis" | "Perlu Restock";

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock_stand: number;
  is_po_open: boolean;
  is_signature: boolean;
  image_url: string;
  created_at?: string;
}

export interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  order_type: OrderType | string;
  pickup_date: string;
  total_amount: number;
  payment_method: PaymentMethod | string;
  payment_status: PaymentStatus | string;
  order_status: OrderStatus | string;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  subtotal: number;
}

export interface Supplier {
  id: string;
  supplier_name: string;
  ingredient_name: string;
  contact_phone: string;
  stock_status: StockStatus | string;
  last_order_date: string | null;
}

export type CartMap = Record<string, number>;

export interface BestSellerItem {
  product: Product;
  qty: number;
  revenue: number;
}

export interface LoyalCustomer {
  name: string;
  phone: string;
  count: number;
  total: number;
}

export interface ProductFormState {
  name: string;
  category: string;
  description: string;
  price: string;
  stock_stand: string;
  is_po_open: boolean;
  is_signature: boolean;
  image_url: string;
}

export interface SupplierFormState {
  supplier_name: string;
  ingredient_name: string;
  contact_phone: string;
  stock_status: StockStatus;
  last_order_date: string;
}

export const PRESET_CATEGORIES = [
  "Brownies",
  "Cake & Tart",
  "Dessert Box",
  "Pudding & Jelly",
  "Cookies",
  "Pastry",
] as const;

export const ORDER_STATUSES: OrderStatus[] = [
  "Menunggu Konfirmasi",
  "Diproses",
  "Siap Diambil",
  "Selesai",
];

export const PAYMENT_STATUSES: PaymentStatus[] = [
  "Menunggu Pembayaran",
  "Lunas",
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  "QRIS",
  "Transfer Bank",
  "Cash",
];

export const STOCK_STATUSES: StockStatus[] = [
  "Aman",
  "Menipis",
  "Perlu Restock",
];

export const BLANK_PRODUCT_FORM: ProductFormState = {
  name: "",
  category: "Cake & Tart",
  description: "",
  price: "",
  stock_stand: "0",
  is_po_open: true,
  is_signature: false,
  image_url: "",
};

export const BLANK_SUPPLIER_FORM: SupplierFormState = {
  supplier_name: "",
  ingredient_name: "",
  contact_phone: "",
  stock_status: "Aman",
  last_order_date: "",
};

export function formatRupiah(value: number | string): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function formatDateLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const datePart = value.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function getFallbackImage(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("brownie")) {
    return "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80";
  }
  if (lower.includes("box")) {
    return "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80";
  }
  if (lower.includes("pudding") || lower.includes("jelly")) {
    return "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80";
  }
  if (lower.includes("cookie")) {
    return "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=80";
  }
  if (lower.includes("pastry")) {
    return "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80";
  }
  return "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80";
}
