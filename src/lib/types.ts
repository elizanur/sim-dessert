export type DbOrderType = "PO" | "Stand";
export type CheckoutMethod = "Stand" | "PO" | "Delivery";
export type PaymentMethod = "QRIS" | "Transfer Bank" | "Cash";
export type PaymentStatus = "Menunggu Pembayaran" | "Lunas";
export type OrderStatus =
  | "Menunggu Konfirmasi"
  | "Diproses"
  | "Siap Diambil"
  | "Selesai";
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
  order_type: DbOrderType | string;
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
  po_note: string;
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

export type ChatSender = "customer" | "admin" | "bot";

export interface ChatMessage {
  id: string;
  session_id: string;
  customer_name: string;
  customer_contact: string;
  order_code: string;
  sender: ChatSender;
  message: string;
  created_at: string;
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

export const DELIVERY_SHIPPING_FEE = 10000;

export function getDeliveryShippingFee(method: CheckoutMethod | string): number {
  return method.trim().toLowerCase() === "delivery" ? DELIVERY_SHIPPING_FEE : 0;
}

export function getOrderStatusLabel(status: string, method: string): string {
  if (
    status === "Siap Diambil" &&
    method.trim().toLowerCase() === "delivery"
  ) {
    return "Siap Diantar";
  }
  return status;
}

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
  po_note: "",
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

export function formatTimeLabel(value: string | null | undefined): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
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

const PO_BATCH_MARKER = "\n[PO_BATCH:";

export function parseProductDescription(rawDescription: string | null | undefined): {
  description: string;
  poNote: string;
} {
  const raw = rawDescription || "";
  const idx = raw.indexOf(PO_BATCH_MARKER);
  if (idx === -1) {
    return { description: raw, poNote: "" };
  }
  const cleanDescription = raw.slice(0, idx).trim();
  const tail = raw.slice(idx + PO_BATCH_MARKER.length);
  const endIdx = tail.lastIndexOf("]");
  const poNote = (endIdx !== -1 ? tail.slice(0, endIdx) : tail).trim();
  return { description: cleanDescription, poNote };
}

export function composeProductDescription(
  description: string,
  poNote: string
): string {
  const cleanDesc = description.trim();
  const cleanNote = poNote.replace(/\]/g, ")").trim();
  if (!cleanNote) return cleanDesc;
  return cleanDesc
    ? `${cleanDesc}${PO_BATCH_MARKER}${cleanNote}]`
    : `${PO_BATCH_MARKER.trimStart()}${cleanNote}]`;
}

export interface ParsedOrderMeta {
  customerName: string;
  isDelivery: boolean;
  deliveryAddress: string;
  deliveryNote: string;
  isTentativePoDate: boolean;
  displayMethod: CheckoutMethod;
}

const DELIVERY_TAG = " [Delivery: ";
const TENTATIVE_TAG = " [PO_TENTATIVE]";

export function composeOrderCustomerName(options: {
  customerName: string;
  method: CheckoutMethod;
  deliveryAddress?: string;
  deliveryNote?: string;
  isTentativePoDate?: boolean;
}): string {
  let encoded = options.customerName.trim();
  if (options.isTentativePoDate) {
    encoded += TENTATIVE_TAG;
  }
  if (options.method === "Delivery") {
    const cleanAddress = (options.deliveryAddress || "").replace(/\]/g, ")").trim();
    const cleanNote = (options.deliveryNote || "").replace(/\]/g, ")").trim();
    const payload = cleanNote
      ? `${cleanAddress} | Patokan: ${cleanNote}`
      : cleanAddress;
    encoded += `${DELIVERY_TAG}${payload}]`;
  }
  return encoded;
}

export function parseOrderMeta(order: Pick<Order, "customer_name" | "order_type">): ParsedOrderMeta {
  let working = order.customer_name || "";
  let isTentativePoDate = false;
  let isDelivery = false;
  let deliveryAddress = "";
  let deliveryNote = "";

  if (working.includes(TENTATIVE_TAG)) {
    isTentativePoDate = true;
    working = working.replace(TENTATIVE_TAG, "");
  }

  const deliveryIdx = working.indexOf(DELIVERY_TAG);
  if (deliveryIdx !== -1) {
    isDelivery = true;
    const before = working.slice(0, deliveryIdx);
    const tail = working.slice(deliveryIdx + DELIVERY_TAG.length);
    const endIdx = tail.lastIndexOf("]");
    const inside = (endIdx !== -1 ? tail.slice(0, endIdx) : tail).trim();
    const patokanIdx = inside.indexOf(" | Patokan: ");
    if (patokanIdx !== -1) {
      deliveryAddress = inside.slice(0, patokanIdx).trim();
      deliveryNote = inside.slice(patokanIdx + " | Patokan: ".length).trim();
    } else {
      deliveryAddress = inside;
    }
    working = before;
  }

  const displayMethod: CheckoutMethod = isDelivery
    ? "Delivery"
    : order.order_type === "Stand"
      ? "Stand"
      : "PO";

  return {
    customerName: working.trim() || "Pelanggan",
    isDelivery,
    deliveryAddress,
    deliveryNote,
    isTentativePoDate,
    displayMethod,
  };
}

export function normalizeImageUrl(raw: string | null | undefined): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("public/")) {
    return `/${trimmed.slice("public/".length)}`;
  }
  return trimmed;
}
