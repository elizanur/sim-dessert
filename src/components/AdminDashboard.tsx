"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CakeSlice,
  ChevronRight,
  Clock3,
  LogOut,
  Menu,
  MessageCircle,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { Modal } from "@/components/Modal";
import { ProductImage } from "@/components/ProductImage";
import { getActiveSupabaseChatTable } from "@/lib/chatStorage";
import { supabase } from "@/lib/supabase";
import {
  BLANK_PRODUCT_FORM,
  BLANK_SUPPLIER_FORM,
  DELIVERY_SHIPPING_FEE,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PRESET_CATEGORIES,
  STOCK_STATUSES,
  composeProductDescription,
  formatDateLabel,
  formatRupiah,
  formatTimeLabel,
  getFallbackImage,
  getOrderStatusLabel,
  normalizeImageUrl,
  parseOrderMeta,
  parseProductDescription,
  type BestSellerItem,
  type ChatMessage,
  type LoyalCustomer,
  type Order,
  type OrderItem,
  type Product,
  type ProductFormState,
  type StockStatus,
  type Supplier,
  type SupplierFormState,
} from "@/lib/types";

type AdminTab = "Ringkasan" | "Pesanan" | "Produk" | "Pemasok" | "Pesan";

interface AdminDashboardProps {
  products: Product[];
  orders: Order[];
  orderItems: OrderItem[];
  suppliers: Supplier[];
  chatMessages: ChatMessage[];
  chatSource: "supabase" | "local";
  onLogout: () => void;
  onRefreshData?: () => Promise<void>;
  onRefreshChats?: () => Promise<void>;
  onSaveProduct: (
    payload: {
      name: string;
      category: string;
      description: string;
      price: number;
      stock_stand: number;
      is_po_open: boolean;
      is_signature: boolean;
      image_url: string;
    },
    editingId?: string
  ) => Promise<boolean>;
  onDeleteProduct: (product: Product) => Promise<void>;
  onToggleProduct: (
    product: Product,
    field: "is_po_open" | "is_signature"
  ) => Promise<void>;
  onAdjustStock: (product: Product, delta: number) => Promise<void>;
  onUpdateOrder: (
    orderId: string,
    column: "order_status" | "payment_status",
    value: string
  ) => Promise<void>;
  onSaveSupplier: (
    payload: {
      supplier_name: string;
      ingredient_name: string;
      contact_phone: string;
      stock_status: StockStatus;
      last_order_date: string | null;
    },
    editingId?: string
  ) => Promise<boolean>;
  onDeleteSupplier: (supplier: Supplier) => Promise<void>;
  onSendAdminChatReply: (payload: {
    session_id: string;
    customer_name: string;
    customer_contact: string;
    order_code: string;
    message: string;
  }) => Promise<void>;
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: ReactNode }> = [
  { id: "Ringkasan", label: "Ringkasan", icon: <Box size={17} /> },
  { id: "Pesanan", label: "Pesanan", icon: <ShoppingBag size={17} /> },
  { id: "Produk", label: "Produk & PO", icon: <CakeSlice size={17} /> },
  { id: "Pesan", label: "Chat", icon: <MessageCircle size={17} /> },
  { id: "Pemasok", label: "Pemasok", icon: <Truck size={17} /> },
];

export function AdminDashboard({
  products,
  orders,
  orderItems,
  suppliers,
  chatMessages,
  chatSource,
  onLogout,
  onRefreshData,
  onRefreshChats,
  onSaveProduct,
  onDeleteProduct,
  onToggleProduct,
  onAdjustStock,
  onUpdateOrder,
  onSaveSupplier,
  onDeleteSupplier,
  onSendAdminChatReply,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("Ringkasan");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [orderTypeFilter, setOrderTypeFilter] = useState("Semua");
  const [orderStatusFilter, setOrderStatusFilter] = useState("Semua Status");
  const [realtimePatch, setRealtimePatch] = useState<{
    inserted: Record<string, Order>;
    updated: Record<string, Order>;
    deletedIds: Record<string, true>;
  }>({ inserted: {}, updated: {}, deletedIds: {} });

  useEffect(() => {
    const channel = supabase
      .channel("admin-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          if (payload.eventType === "INSERT" && payload.new) {
            const inserted = payload.new as Order;
            setRealtimePatch((prev) => ({
              ...prev,
              inserted: { ...prev.inserted, [inserted.id]: inserted },
            }));
          } else if (payload.eventType === "UPDATE" && payload.new) {
            const updated = payload.new as Order;
            setRealtimePatch((prev) => ({
              ...prev,
              updated: { ...prev.updated, [updated.id]: updated },
            }));
          } else if (payload.eventType === "DELETE" && payload.old) {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              const removedId = removed.id;
              setRealtimePatch((prev) => ({
                ...prev,
                deletedIds: { ...prev.deletedIds, [removedId]: true },
              }));
            }
          }
          if (onRefreshData) {
            void onRefreshData();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        () => {
          if (onRefreshData) void onRefreshData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          if (onRefreshData) void onRefreshData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "suppliers" },
        () => {
          if (onRefreshData) void onRefreshData();
        }
      );

    const chatTable = getActiveSupabaseChatTable();
    if (chatTable) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: chatTable },
        () => {
          if (onRefreshChats) void onRefreshChats();
        }
      );
    }

    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [onRefreshData, onRefreshChats]);

  const effectiveOrders = useMemo(() => {
    const baseById = new Map<string, Order>();
    orders.forEach((order) => {
      if (!realtimePatch.deletedIds[order.id]) {
        baseById.set(order.id, realtimePatch.updated[order.id] || order);
      }
    });
    Object.values(realtimePatch.inserted).forEach((inserted) => {
      if (!realtimePatch.deletedIds[inserted.id] && !baseById.has(inserted.id)) {
        baseById.set(inserted.id, realtimePatch.updated[inserted.id] || inserted);
      }
    });
    return Array.from(baseById.values()).sort((a, b) =>
      (b.created_at || "").localeCompare(a.created_at || "")
    );
  }, [orders, realtimePatch]);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] =
    useState<ProductFormState>(BLANK_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(
    null
  );
  const [supplierForm, setSupplierForm] =
    useState<SupplierFormState>(BLANK_SUPPLIER_FORM);
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [replyDraft, setReplyDraft] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const itemsByOrderId = useMemo(() => {
    const map = new Map<string, Array<{ name: string; qty: number }>>();
    orderItems.forEach((item) => {
      const product = productById.get(item.product_id);
      const list = map.get(item.order_id) || [];
      list.push({
        name: product?.name || "Produk",
        qty: item.quantity,
      });
      map.set(item.order_id, list);
    });
    return map;
  }, [orderItems, productById]);

  const activeOrdersCount = useMemo(
    () =>
      effectiveOrders.filter((order) => order.order_status !== "Selesai")
        .length,
    [effectiveOrders]
  );

  const handleOrderFieldChange = (
    order: Order,
    column: "order_status" | "payment_status",
    value: string
  ) => {
    setRealtimePatch((prev) => ({
      ...prev,
      updated: {
        ...prev.updated,
        [order.id]: { ...order, [column]: value },
      },
    }));
    void onUpdateOrder(order.id, column, value);
  };

  const totalRevenue = useMemo(
    () =>
      effectiveOrders
        .filter(
          (o) => o.payment_status === "Lunas" || o.order_status === "Selesai"
        )
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    [effectiveOrders]
  );

  const activePoCount = useMemo(
    () => products.filter((p) => p.is_po_open).length,
    [products]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock_stand <= 5),
    [products]
  );

  const bestSellers: BestSellerItem[] = useMemo(() => {
    const stats = new Map<string, { qty: number; revenue: number }>();
    orderItems.forEach((item) => {
      const prev = stats.get(item.product_id) || { qty: 0, revenue: 0 };
      prev.qty += item.quantity;
      prev.revenue += Number(item.subtotal || 0);
      stats.set(item.product_id, prev);
    });
    return Array.from(stats.entries())
      .map(([productId, stat]) => {
        const product = productById.get(productId);
        if (!product) return null;
        return { product, qty: stat.qty, revenue: stat.revenue };
      })
      .filter((entry): entry is BestSellerItem => entry !== null)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [orderItems, productById]);

  const loyalCustomers: LoyalCustomer[] = useMemo(() => {
    const map = new Map<string, LoyalCustomer>();
    effectiveOrders.forEach((order) => {
      const meta = parseOrderMeta(order);
      const phoneKey = order.customer_phone.trim();
      const current = map.get(phoneKey) || {
        name: meta.customerName,
        phone: order.customer_phone,
        count: 0,
        total: 0,
      };
      current.count += 1;
      current.total += Number(order.total_amount || 0);
      map.set(phoneKey, current);
    });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || b.total - a.total)
      .slice(0, 6);
  }, [effectiveOrders]);

  const filteredOrders = useMemo(
    () =>
      effectiveOrders.filter((o) => {
        const meta = parseOrderMeta(o);
        const matchType =
          orderTypeFilter === "Semua" ||
          (orderTypeFilter === "Delivery"
            ? meta.isDelivery
            : !meta.isDelivery && o.order_type === orderTypeFilter);
        const matchStatus =
          orderStatusFilter === "Semua Status" ||
          o.order_status === orderStatusFilter;
        return matchType && matchStatus;
      }),
    [effectiveOrders, orderTypeFilter, orderStatusFilter]
  );

  const chatThreads = useMemo(() => {
    const map = new Map<
      string,
      {
        sessionId: string;
        customerName: string;
        customerContact: string;
        orderCode: string;
        messages: ChatMessage[];
        lastMessageAt: string;
        hasAdminReply: boolean;
      }
    >();

    chatMessages.forEach((msg) => {
      const existing = map.get(msg.session_id) || {
        sessionId: msg.session_id,
        customerName: msg.customer_name || "Pelanggan",
        customerContact: msg.customer_contact || "-",
        orderCode: msg.order_code || "",
        messages: [],
        lastMessageAt: msg.created_at,
        hasAdminReply: false,
      };
      if (msg.sender === "customer" && msg.customer_name) {
        existing.customerName = msg.customer_name;
      }
      if (msg.sender === "customer" && msg.customer_contact) {
        existing.customerContact = msg.customer_contact;
      }
      if (msg.order_code) {
        existing.orderCode = msg.order_code;
      }
      if (msg.sender === "admin") {
        existing.hasAdminReply = true;
      }
      existing.messages.push(msg);
      existing.lastMessageAt = msg.created_at;
      map.set(msg.session_id, existing);
    });

    return Array.from(map.values()).sort((a, b) =>
      b.lastMessageAt.localeCompare(a.lastMessageAt)
    );
  }, [chatMessages]);

  const activeThread = useMemo(() => {
    if (!chatThreads.length) return null;
    return (
      chatThreads.find((t) => t.sessionId === selectedSessionId) ||
      chatThreads[0]
    );
  }, [chatThreads, selectedSessionId]);

  const pendingChatCount = useMemo(
    () =>
      chatThreads.filter(
        (t) =>
          t.messages.some((m) => m.sender === "customer") && !t.hasAdminReply
      ).length,
    [chatThreads]
  );

  const categorySuggestions = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRESET_CATEGORIES,
          ...products.map((p) => p.category).filter(Boolean),
        ])
      ),
    [products]
  );

  const openAddProduct = () => {
    setEditingProductId(null);
    setProductForm(BLANK_PRODUCT_FORM);
    setFailedPreviewUrl(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    const parsed = parseProductDescription(product.description);
    setEditingProductId(product.id);
    setProductForm({
      name: product.name,
      category: product.category,
      description: parsed.description,
      po_note: parsed.poNote,
      price: String(product.price),
      stock_stand: String(product.stock_stand),
      is_po_open: product.is_po_open,
      is_signature: product.is_signature,
      image_url: product.image_url || "",
    });
    setFailedPreviewUrl(null);
    setProductModalOpen(true);
  };

  const handleProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    const composedDescription = composeProductDescription(
      productForm.description,
      productForm.po_note
    );
    const ok = await onSaveProduct(
      {
        name: productForm.name.trim(),
        category: productForm.category.trim() || "Cake & Tart",
        description: composedDescription,
        price: Number(productForm.price),
        stock_stand: Math.max(0, Number(productForm.stock_stand)),
        is_po_open: productForm.is_po_open,
        is_signature: productForm.is_signature,
        image_url: normalizeImageUrl(productForm.image_url),
      },
      editingProductId || undefined
    );
    setSavingProduct(false);
    if (ok) {
      setProductModalOpen(false);
      setEditingProductId(null);
      setProductForm(BLANK_PRODUCT_FORM);
    }
  };

  const openAddSupplier = () => {
    setEditingSupplierId(null);
    setSupplierForm(BLANK_SUPPLIER_FORM);
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (supplier: Supplier) => {
    setEditingSupplierId(supplier.id);
    setSupplierForm({
      supplier_name: supplier.supplier_name,
      ingredient_name: supplier.ingredient_name,
      contact_phone: supplier.contact_phone,
      stock_status: (STOCK_STATUSES.includes(supplier.stock_status as StockStatus)
        ? supplier.stock_status
        : "Aman") as StockStatus,
      last_order_date: supplier.last_order_date || "",
    });
    setSupplierModalOpen(true);
  };

  const handleSupplierSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSupplier(true);
    const ok = await onSaveSupplier(
      {
        supplier_name: supplierForm.supplier_name.trim(),
        ingredient_name: supplierForm.ingredient_name.trim(),
        contact_phone: supplierForm.contact_phone.trim(),
        stock_status: supplierForm.stock_status,
        last_order_date: supplierForm.last_order_date || null,
      },
      editingSupplierId || undefined
    );
    setSavingSupplier(false);
    if (ok) {
      setSupplierModalOpen(false);
      setEditingSupplierId(null);
      setSupplierForm(BLANK_SUPPLIER_FORM);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyDraft.trim()) return;
    setSendingReply(true);
    await onSendAdminChatReply({
      session_id: activeThread.sessionId,
      customer_name: activeThread.customerName,
      customer_contact: activeThread.customerContact,
      order_code: activeThread.orderCode,
      message: replyDraft.trim(),
    });
    setReplyDraft("");
    setSendingReply(false);
  };

  const initials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0] || "")
      .slice(0, 2)
      .join("")
      .toUpperCase() || "PL";

  const kpiCards = [
    {
      label: "Total Pendapatan",
      value: formatRupiah(totalRevenue),
      desc: "Pesanan Lunas / Selesai",
      icon: <Wallet size={18} />,
      badgeClass: "bg-[#f8eee8] text-[#6F4E37]",
    },
    {
      label: "Total Pesanan",
      value: String(effectiveOrders.length),
      desc: `${effectiveOrders.filter((o) => o.order_type === "PO").length} PO · ${
        effectiveOrders.filter((o) => o.order_type === "Stand").length
      } Stand`,
      icon: <ShoppingBag size={18} />,
      badgeClass: "bg-[#f2effb] text-[#7b6ba5]",
    },
    {
      label: "PO Aktif",
      value: String(activePoCount),
      desc: `Dari ${products.length} total menu`,
      icon: <Clock3 size={18} />,
      badgeClass: "bg-[#edf5ee] text-[#568261]",
    },
    {
      label: "Stok Menipis",
      value: String(lowStockProducts.length),
      desc: "Produk stok stand ≤ 5",
      icon: <AlertTriangle size={18} />,
      badgeClass: "bg-[#FFE4E6] text-[#E11D48]",
    },
  ];

  const activePageTitle =
    activeTab === "Ringkasan"
      ? "Dashboard Analitik"
      : activeTab === "Pesanan"
        ? "Manajemen Pesanan & Pengiriman"
        : activeTab === "Produk"
          ? "Manajemen Produk, Stok & Jadwal PO"
          : activeTab === "Pesan"
            ? "Pesan & Chat Pelanggan"
            : "Manajemen Bahan Baku & Pemasok";

  const handleSelectTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setIsSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#FFFDF9] text-[#32271f]">
      {/* Mobile Slide-Over Backdrop & Drawer (< lg) */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen h-[100dvh] w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-[#F3E8E2] bg-white px-5 py-6 shadow-2xl transition-transform duration-300 lg:hidden ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Sidebar Navigasi Mobile"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#6F4E37] text-white">
              <CakeSlice size={19} />
            </span>
            <div className="min-w-0">
              <strong className="block truncate font-serif text-[17px] leading-5 tracking-wide text-[#32271f]">
                SWEETLY ADMIN
              </strong>
              <small className="block truncate text-[9px] font-semibold tracking-[.18em] text-[#8B5A2B]">
                HOMEMADE DESSERT
              </small>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#f7eee8] text-[#6F4E37] transition hover:bg-[#efe0d6]"
            aria-label="Tutup sidebar"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mt-7 text-[9px] font-bold uppercase tracking-[.19em] text-[#ae9d90]">
          Menu Navigasi
        </div>

        <nav className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {ADMIN_TABS.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => handleSelectTab(tab.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#f7eee8] text-[#6F4E37]"
                  : "text-[#897b70] hover:bg-[#faf8f6]"
              }`}
            >
              <span className="shrink-0">{tab.icon}</span>
              <span className="truncate">{tab.label}</span>
              {tab.id === "Pesanan" && activeOrdersCount > 0 && (
                <span className="ml-auto shrink-0 rounded-full bg-[#e6d4c8] px-2 py-0.5 text-[10px] text-[#6F4E37]">
                  {activeOrdersCount}
                </span>
              )}
              {tab.id === "Produk" && lowStockProducts.length > 0 && (
                <span className="ml-auto shrink-0 rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] text-[#E11D48]">
                  {lowStockProducts.length}
                </span>
              )}
              {tab.id === "Pesan" && pendingChatCount > 0 && (
                <span className="ml-auto shrink-0 rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] text-[#E11D48]">
                  {pendingChatCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-4 space-y-3 border-t border-[#F3E8E2] pt-4">
          <div className="rounded-2xl border border-[#F3E8E2] bg-[#faf3ed] p-3.5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-[#E11D48]">
                <Sparkles size={15} />
              </span>
              <div className="min-w-0">
                <strong className="block truncate text-xs text-[#4b382c]">
                  Admin Sweetly
                </strong>
                <span className="flex items-center gap-1.5 text-[10px] text-[#568261]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#64a375]" />
                  Real-time Supabase
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsSidebarOpen(false);
              onLogout();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#e7d6cb] bg-white px-4 py-2.5 text-xs font-semibold text-[#6F4E37] transition hover:bg-[#faf5f1]"
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Desktop Collapsible Sidebar (>= lg) */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-[#F3E8E2] bg-white py-6 transition-all duration-300 lg:sticky lg:top-0 lg:flex lg:h-screen lg:self-start lg:overflow-y-auto ${
          desktopSidebarOpen ? "lg:w-64 lg:px-5" : "lg:w-20 lg:px-3"
        }`}
        aria-label="Sidebar Navigasi Desktop"
      >
        <div
          className={`flex items-center ${
            desktopSidebarOpen ? "justify-between gap-2" : "justify-center"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#6F4E37] text-white">
              <CakeSlice size={19} />
            </span>
            {desktopSidebarOpen && (
              <div className="min-w-0">
                <strong className="block truncate font-serif text-[16px] leading-5 tracking-wide text-[#32271f]">
                  SWEETLY ADMIN
                </strong>
                <small className="block truncate text-[9px] font-semibold tracking-[.18em] text-[#8B5A2B]">
                  HOMEMADE DESSERT
                </small>
              </div>
            )}
          </div>
          {desktopSidebarOpen && (
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen(false)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#8B5A2B] transition hover:bg-[#faf3ed]"
              aria-label="Kecilkan sidebar"
              title="Kecilkan sidebar"
            >
              <PanelLeftClose size={17} />
            </button>
          )}
        </div>

        {!desktopSidebarOpen && (
          <button
            type="button"
            onClick={() => setDesktopSidebarOpen(true)}
            className="mx-auto mt-3 grid h-8 w-8 place-items-center rounded-lg text-[#8B5A2B] transition hover:bg-[#faf3ed]"
            aria-label="Lebarkan sidebar"
            title="Lebarkan sidebar"
          >
            <PanelLeftOpen size={17} />
          </button>
        )}

        {desktopSidebarOpen && (
          <div className="mt-8 text-[9px] font-bold uppercase tracking-[.19em] text-[#ae9d90]">
            Menu Navigasi
          </div>
        )}

        <nav className="mt-3 flex-1 space-y-1 overflow-y-auto">
          {ADMIN_TABS.map((tab) => {
            const badgeCount =
              tab.id === "Pesanan"
                ? activeOrdersCount
                : tab.id === "Produk"
                  ? lowStockProducts.length
                  : tab.id === "Pesan"
                    ? pendingChatCount
                    : 0;
            const badgeClass =
              tab.id === "Pesanan"
                ? "bg-[#e6d4c8] text-[#6F4E37]"
                : "bg-[#FFE4E6] text-[#E11D48]";

            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => handleSelectTab(tab.id)}
                title={tab.label}
                className={`relative flex w-full items-center rounded-xl py-3 text-xs font-semibold transition ${
                  desktopSidebarOpen
                    ? "gap-3 px-3.5 text-left"
                    : "justify-center px-2"
                } ${
                  activeTab === tab.id
                    ? "bg-[#f7eee8] text-[#6F4E37]"
                    : "text-[#897b70] hover:bg-[#faf8f6]"
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                {desktopSidebarOpen && (
                  <>
                    <span className="truncate">{tab.label}</span>
                    {badgeCount > 0 && (
                      <span
                        className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] ${badgeClass}`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </>
                )}
                {!desktopSidebarOpen && badgeCount > 0 && (
                  <span
                    className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                      tab.id === "Pesanan" ? "bg-[#8B5A2B]" : "bg-[#E11D48]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 space-y-3 border-t border-[#F3E8E2] pt-4">
          {desktopSidebarOpen ? (
            <div className="rounded-2xl border border-[#F3E8E2] bg-[#faf3ed] p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-[#E11D48]">
                  <Sparkles size={15} />
                </span>
                <div className="min-w-0">
                  <strong className="block truncate text-xs text-[#4b382c]">
                    Admin Sweetly
                  </strong>
                  <span className="flex items-center gap-1.5 text-[10px] text-[#568261]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#64a375]" />
                    Sinkron Real-Time
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="mx-auto grid h-9 w-9 place-items-center rounded-xl border border-[#F3E8E2] bg-[#faf3ed] text-[#E11D48]"
              title="Admin Sweetly · Real-time Supabase"
            >
              <Sparkles size={15} />
            </div>
          )}

          <button
            type="button"
            onClick={onLogout}
            title="Logout"
            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-[#e7d6cb] bg-white py-2.5 text-xs font-semibold text-[#6F4E37] transition hover:bg-[#faf5f1] ${
              desktopSidebarOpen ? "px-3.5" : "px-2"
            }`}
          >
            <LogOut size={15} className="shrink-0" />
            {desktopSidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#F3E8E2] bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#F3E8E2] bg-white text-[#6F4E37] transition hover:bg-[#faf3ed] lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu size={18} />
            </button>

            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#F3E8E2] bg-white text-[#6F4E37] transition hover:bg-[#faf3ed] lg:grid"
              aria-label={
                desktopSidebarOpen ? "Tutup sidebar" : "Buka sidebar"
              }
              title={desktopSidebarOpen ? "Tutup sidebar" : "Buka sidebar"}
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose size={17} />
              ) : (
                <PanelLeftOpen size={17} />
              )}
            </button>

            <div className="min-w-0">
              <span className="block truncate text-[10px] font-semibold uppercase tracking-[.14em] text-[#8B5A2B]">
                Sweetly Admin · {activeTab}
              </span>
              <strong className="block truncate font-serif text-base text-[#46352a] sm:text-lg">
                {activePageTitle}
              </strong>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf6ed] px-3 py-1.5 text-[10px] font-semibold text-[#568261]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#64a375]" />
              <span className="hidden sm:inline">Realtime</span>
              <span className="sm:hidden">Live</span>
            </span>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1400px] overflow-x-clip px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#8B5A2B]">
                <span>Sweetly Admin</span>
                <ChevronRight size={12} />
                <span className="text-[#85766b]">{activeTab}</span>
              </div>
              <h1 className="mt-1.5 break-words font-serif text-[26px] leading-tight tracking-tight text-[#46352a] sm:text-[32px]">
                {activePageTitle}
              </h1>
              <p className="mt-1 break-words text-xs leading-5 text-[#98867a]">
                Kelola operasional Sweetly secara real-time untuk Stand,
                Delivery, dan Pre-Order per batch.
              </p>
            </div>

            {activeTab === "Produk" && (
              <button
                type="button"
                onClick={openAddProduct}
                className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-3 text-xs font-semibold text-white shadow-md shadow-[#6F4E37]/15 transition hover:bg-[#563b29]"
              >
                <Plus size={15} /> Tambah Produk
              </button>
            )}

            {activeTab === "Pemasok" && (
              <button
                type="button"
                onClick={openAddSupplier}
                className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-3 text-xs font-semibold text-white shadow-md shadow-[#6F4E37]/15 transition hover:bg-[#563b29]"
              >
                <Plus size={15} /> Tambah Pemasok
              </button>
            )}
          </div>

          {activeTab === "Ringkasan" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {kpiCards.map((card) => (
                  <div
                    key={card.label}
                    className="rounded-2xl border border-[#F3E8E2] bg-white p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#927f72]">
                        {card.label}
                      </span>
                      <span
                        className={`grid h-9 w-9 place-items-center rounded-xl ${card.badgeClass}`}
                      >
                        {card.icon}
                      </span>
                    </div>
                    <strong className="mt-3 block font-serif text-[26px] text-[#47362a] sm:text-[28px]">
                      {card.value}
                    </strong>
                    <span className="mt-1 block text-[11px] text-[#9b8a7e]">
                      {card.desc}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[1.35fr_.9fr]">
                <div className="min-w-0 rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="flex items-center justify-between border-b border-[#F3E8E2] px-5 py-4">
                    <div>
                      <h2 className="font-serif text-lg text-[#4b382c]">
                        Pesanan Terbaru
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[#9a897e]">
                        Transaksi Stand, Delivery, dan PO terkini
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("Pesanan")}
                      className="flex items-center gap-1 text-xs font-semibold text-[#6F4E37] hover:underline"
                    >
                      Lihat semua <ArrowRight size={13} />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left">
                      <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.12em] text-[#aa9a8e]">
                        <tr>
                          <th className="px-5 py-3">Pesanan</th>
                          <th className="px-3 py-3">Pelanggan</th>
                          <th className="px-3 py-3">Total</th>
                          <th className="px-5 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {effectiveOrders.slice(0, 5).map((o) => {
                          const meta = parseOrderMeta(o);
                          return (
                            <tr
                              key={o.id}
                              className="border-t border-[#f4efeb] text-xs"
                            >
                              <td className="px-5 py-3.5 font-mono font-semibold text-[#6F4E37]">
                                {o.order_code}
                                <span className="mt-0.5 block font-sans text-[10px] font-normal text-[#a59487]">
                                  {formatDateLabel(o.created_at)}
                                </span>
                              </td>
                              <td className="px-3 py-3.5">
                                <strong className="font-medium text-[#4b382c]">
                                  {meta.customerName}
                                </strong>
                                <span className="mt-0.5 block text-[10px] text-[#a39386]">
                                  {meta.displayMethod} ·{" "}
                                  {meta.isTentativePoDate
                                    ? "Tentatif PO"
                                    : formatDateLabel(o.pickup_date)}
                                </span>
                              </td>
                              <td className="px-3 py-3.5 font-semibold text-[#4b382c]">
                                {formatRupiah(o.total_amount)}
                                {meta.isDelivery && (
                                  <span className="mt-0.5 block text-[10px] font-normal text-[#8B5A2B]">
                                    incl. ongkir {formatRupiah(DELIVERY_SHIPPING_FEE)}
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className="rounded-full bg-[#faf1e9] px-2.5 py-1 text-[10px] font-semibold text-[#6F4E37]">
                                  {getOrderStatusLabel(
                                    o.order_status,
                                    meta.displayMethod
                                  )}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {!effectiveOrders.length && (
                      <Empty text="Belum ada pesanan masuk." />
                    )}
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="border-b border-[#F3E8E2] px-5 py-4">
                    <h2 className="font-serif text-lg text-[#4b382c]">
                      Menu Best Seller
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#9a897e]">
                      Rekap produk terlaris dari item terjual
                    </p>
                  </div>
                  <div className="divide-y divide-[#f4efeb]">
                    {bestSellers.map(({ product, qty, revenue }, idx) => (
                      <div
                        key={product.id}
                        className="flex items-center gap-3 px-5 py-3.5"
                      >
                        <span
                          className={`grid h-7 w-7 place-items-center rounded-lg text-[10px] font-bold ${
                            idx === 0
                              ? "bg-[#FFE4E6] text-[#E11D48]"
                              : "bg-[#faf3ee] text-[#8B5A2B]"
                          }`}
                        >
                          0{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <strong className="block truncate text-xs text-[#32271f]">
                            {product.name}
                          </strong>
                          <span className="text-[10px] text-[#9a897e]">
                            {product.category} · {formatRupiah(revenue)}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#FFE4E6] px-2.5 py-1 text-[10px] font-semibold text-[#E11D48]">
                          {qty} terjual
                        </span>
                      </div>
                    ))}
                    {!bestSellers.length && (
                      <Empty text="Rekap menu best seller muncul setelah ada transaksi." />
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[1.35fr_.9fr]">
                <div className="min-w-0 rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="border-b border-[#F3E8E2] px-5 py-4">
                    <h2 className="font-serif text-lg text-[#4b382c]">
                      Pelanggan Loyal
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#9a897e]">
                      Rekap transaksi &amp; total belanja pelanggan Sweetly
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                        <tr>
                          <th className="px-5 py-3">Pelanggan</th>
                          <th className="px-3 py-3">No. HP</th>
                          <th className="px-3 py-3">Transaksi</th>
                          <th className="px-5 py-3">Total Belanja</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loyalCustomers.map((customer) => (
                          <tr
                            key={customer.phone}
                            className="border-t border-[#f4efeb]"
                          >
                            <td className="px-5 py-3">
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#f8eee8] text-[10px] font-bold text-[#6F4E37]">
                                {initials(customer.name)}
                              </span>
                              <strong className="ml-2 font-medium text-[#32271f]">
                                {customer.name}
                              </strong>
                            </td>
                            <td className="px-3 py-3 text-[#8a7669]">
                              {customer.phone}
                            </td>
                            <td className="px-3 py-3 font-medium text-[#6F4E37]">
                              {customer.count}x
                            </td>
                            <td className="px-5 py-3 font-semibold text-[#32271f]">
                              {formatRupiah(customer.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!loyalCustomers.length && (
                      <Empty text="Belum ada data pelanggan." />
                    )}
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="flex items-center justify-between border-b border-[#F3E8E2] px-5 py-4">
                    <div>
                      <h2 className="font-serif text-lg text-[#4b382c]">
                        Peringatan Stok Menipis
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[#9a897e]">
                        Produk dengan stok stand ≤ 5 pcs
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("Produk")}
                      className="text-xs font-semibold text-[#6F4E37] hover:underline"
                    >
                      Kelola
                    </button>
                  </div>
                  <div className="divide-y divide-[#f4efeb]">
                    {lowStockProducts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-5 py-3.5"
                      >
                        <div>
                          <strong className="block text-xs text-[#32271f]">
                            {p.name}
                          </strong>
                          <span className="text-[10px] text-[#9a897e]">
                            {p.category}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#FFE4E6] px-2.5 py-1 text-[10px] font-semibold text-[#E11D48]">
                          Sisa {p.stock_stand}
                        </span>
                      </div>
                    ))}
                    {!lowStockProducts.length && (
                      <Empty text="Semua stok stand dalam kondisi aman." />
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "Pesanan" && (
            <div className="overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
              <div className="flex flex-col gap-3 border-b border-[#F3E8E2] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-lg text-[#4b382c]">
                      Daftar Pesanan Masuk
                    </h2>
                    <span className="rounded-full bg-[#faf1e9] px-2.5 py-0.5 text-[10px] font-semibold text-[#6F4E37]">
                      {activeOrdersCount} aktif · {effectiveOrders.length} total
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9a897e]">
                    Filter berdasarkan metode (Stand, PO, Delivery) dan status
                    pesanan.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                  <select
                    value={orderTypeFilter}
                    onChange={(e) => setOrderTypeFilter(e.target.value)}
                    className="w-full rounded-full border border-[#F3E8E2] bg-white px-3.5 py-2 text-xs text-[#4b382c] sm:w-auto"
                    aria-label="Filter metode pesanan"
                  >
                    <option value="Semua">Semua Metode</option>
                    <option value="Stand">Stand</option>
                    <option value="PO">PO</option>
                    <option value="Delivery">Delivery</option>
                  </select>

                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="w-full rounded-full border border-[#F3E8E2] bg-white px-3.5 py-2 text-xs text-[#4b382c] sm:w-auto"
                    aria-label="Filter status pesanan"
                  >
                    <option value="Semua Status">Semua Status</option>
                    {ORDER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status === "Siap Diambil" && orderTypeFilter === "Semua"
                          ? "Siap Diambil / Siap Diantar"
                          : getOrderStatusLabel(status, orderTypeFilter)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Mobile & Small Tablet Card Layout */}
              <div className="divide-y divide-[#f4efeb] md:hidden">
                {filteredOrders.map((order) => {
                  const orderedLines = itemsByOrderId.get(order.id) || [];
                  const meta = parseOrderMeta(order);
                  const productSubtotal = Math.max(
                    0,
                    Number(order.total_amount) -
                      (meta.isDelivery ? DELIVERY_SHIPPING_FEE : 0)
                  );
                  return (
                    <div key={order.id} className="space-y-3 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <strong className="font-mono text-sm text-[#6F4E37]">
                            {order.order_code}
                          </strong>
                          <span className="mt-0.5 block text-[10px] text-[#9e8c80]">
                            {formatDateLabel(order.created_at)}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                            meta.isDelivery
                              ? "bg-[#FFE4E6] text-[#E11D48]"
                              : "bg-[#f8f0ea] text-[#6F4E37]"
                          }`}
                        >
                          {meta.displayMethod}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#fcfaf8] p-3">
                        <strong className="block font-semibold text-[#32271f]">
                          {meta.customerName}
                        </strong>
                        <span className="mt-0.5 block text-[11px] text-[#8c786a]">
                          {order.customer_phone} ·{" "}
                          {meta.isTentativePoDate
                            ? "Jadwal: Tentatif (batch PO)"
                            : `Jadwal: ${formatDateLabel(order.pickup_date)}`}
                        </span>
                        {meta.isDelivery && meta.deliveryAddress && (
                          <p className="mt-1.5 rounded-lg bg-[#faf3ed] px-2.5 py-1.5 text-[11px] leading-4 text-[#6d5b4e]">
                            <strong>Alamat:</strong> {meta.deliveryAddress}
                            {meta.deliveryNote
                              ? ` · Patokan: ${meta.deliveryNote}`
                              : ""}
                          </p>
                        )}
                      </div>

                      {orderedLines.length > 0 && (
                        <ul className="space-y-1 rounded-xl border border-[#F3E8E2] px-3 py-2 text-[11px] text-[#5c483a]">
                          {orderedLines.map((line, i) => (
                            <li key={`${order.id}-m-item-${i}`}>
                              • {line.name} × {line.qty}
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex items-center justify-between border-t border-[#f4efeb] pt-2">
                        <div>
                          <span className="text-[10px] text-[#9e8c80]">
                            Total ({order.payment_method})
                          </span>
                          {meta.isDelivery && (
                            <span className="block text-[10px] text-[#8B5A2B]">
                              Produk {formatRupiah(productSubtotal)} + Ongkir{" "}
                              {formatRupiah(DELIVERY_SHIPPING_FEE)}
                            </span>
                          )}
                        </div>
                        <strong className="text-sm text-[#4b382c]">
                          {formatRupiah(order.total_amount)}
                        </strong>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#8c786a]">
                          Pembayaran
                          <select
                            value={order.payment_status}
                            onChange={(e) =>
                              handleOrderFieldChange(
                                order,
                                "payment_status",
                                e.target.value
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-[#F3E8E2] bg-white px-3 py-2.5 text-xs font-medium text-[#32271f]"
                          >
                            {PAYMENT_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#8c786a]">
                          Status Pesanan
                          <select
                            value={order.order_status}
                            onChange={(e) =>
                              handleOrderFieldChange(
                                order,
                                "order_status",
                                e.target.value
                              )
                            }
                            className="mt-1 w-full rounded-xl border border-[#F3E8E2] bg-white px-3 py-2.5 text-xs font-medium text-[#32271f]"
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {getOrderStatusLabel(
                                  status,
                                  meta.displayMethod
                                )}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>
                  );
                })}
                {!filteredOrders.length && (
                  <Empty text="Belum ada pesanan yang sesuai filter." />
                )}
              </div>

              {/* Tablet & Desktop Table Layout */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[980px] text-left">
                  <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                    <tr>
                      <th className="px-4 py-3">Kode &amp; Tanggal</th>
                      <th className="px-4 py-3">Pelanggan &amp; Alamat</th>
                      <th className="px-4 py-3">Item Pesanan</th>
                      <th className="px-4 py-3">Metode</th>
                      <th className="px-4 py-3">Jadwal</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Pembayaran</th>
                      <th className="px-4 py-3">Status Pesanan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const orderedLines = itemsByOrderId.get(order.id) || [];
                      const meta = parseOrderMeta(order);
                      const productSubtotal = Math.max(
                        0,
                        Number(order.total_amount) -
                          (meta.isDelivery ? DELIVERY_SHIPPING_FEE : 0)
                      );
                      return (
                        <tr
                          key={order.id}
                          className="border-t border-[#f4efeb] align-top text-xs"
                        >
                          <td className="px-4 py-3.5">
                            <strong className="font-mono text-[#6F4E37]">
                              {order.order_code}
                            </strong>
                            <span className="mt-1 block text-[10px] text-[#9e8c80]">
                              {formatDateLabel(order.created_at)}
                            </span>
                          </td>
                          <td className="max-w-[240px] px-4 py-3.5">
                            <strong className="block font-medium text-[#32271f]">
                              {meta.customerName}
                            </strong>
                            <span className="mt-0.5 block text-[10px] text-[#9e8c80]">
                              {order.customer_phone}
                            </span>
                            {meta.isDelivery && meta.deliveryAddress && (
                              <span className="mt-1.5 block rounded-lg bg-[#faf3ed] px-2 py-1 text-[10px] leading-4 text-[#6d5b4e]">
                                Alamat: {meta.deliveryAddress}
                                {meta.deliveryNote
                                  ? ` · Patokan: ${meta.deliveryNote}`
                                  : ""}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-[11px] text-[#6d5b4e]">
                            {orderedLines.length > 0 ? (
                              <ul className="space-y-0.5">
                                {orderedLines.map((line, i) => (
                                  <li key={`${order.id}-item-${i}`}>
                                    {line.name} × {line.qty}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-[#a59487]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                                meta.isDelivery
                                  ? "bg-[#FFE4E6] text-[#E11D48]"
                                  : "bg-[#f8f0ea] text-[#6F4E37]"
                              }`}
                            >
                              {meta.displayMethod}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-[11px]">
                            {meta.isTentativePoDate ? (
                              <span className="text-[#8B5A2B]">
                                Tentatif (batch PO)
                              </span>
                            ) : (
                              formatDateLabel(order.pickup_date)
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#32271f]">
                            {formatRupiah(order.total_amount)}
                            {meta.isDelivery && (
                              <span className="mt-0.5 block text-[10px] font-normal text-[#8B5A2B]">
                                Produk {formatRupiah(productSubtotal)} + Ongkir{" "}
                                {formatRupiah(DELIVERY_SHIPPING_FEE)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              value={order.payment_status}
                              onChange={(e) =>
                                handleOrderFieldChange(
                                  order,
                                  "payment_status",
                                  e.target.value
                                )
                              }
                              className="rounded-lg border border-[#F3E8E2] bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              {PAYMENT_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>
                            <span className="mt-1 block text-[10px] text-[#9e8c80]">
                              {order.payment_method}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              value={order.order_status}
                              onChange={(e) =>
                                handleOrderFieldChange(
                                  order,
                                  "order_status",
                                  e.target.value
                                )
                              }
                              className="rounded-lg border border-[#F3E8E2] bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              {ORDER_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {getOrderStatusLabel(
                                    status,
                                    meta.displayMethod
                                  )}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!filteredOrders.length && (
                  <Empty text="Belum ada pesanan yang sesuai filter." />
                )}
              </div>
            </div>
          )}

          {activeTab === "Produk" && (
            <div className="max-w-full overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
              <div className="border-b border-[#F3E8E2] px-5 py-4">
                <h2 className="font-serif text-lg text-[#4b382c]">
                  Katalog Produk &amp; Jadwal Batch PO
                </h2>
                <p className="text-[11px] text-[#9a897e]">
                  Toggle cepat Buka PO / Tutup PO kapan saja, atur stok stand,
                  dan tambahkan catatan jadwal batch PO per produk.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] text-left">
                  <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                    <tr>
                      <th className="px-5 py-3">Produk</th>
                      <th className="px-4 py-3">Harga</th>
                      <th className="px-4 py-3">Stok Stand</th>
                      <th className="px-4 py-3">Status PO</th>
                      <th className="px-4 py-3">Catatan Jadwal / Batch PO</th>
                      <th className="px-4 py-3">Signature</th>
                      <th className="px-5 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => {
                      const parsed = parseProductDescription(
                        product.description
                      );
                      return (
                        <tr
                          key={product.id}
                          className="border-t border-[#f4efeb] text-xs"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <ProductImage
                                src={product.image_url}
                                category={product.category}
                                alt={product.name}
                                className="h-11 w-11 shrink-0 rounded-xl object-cover"
                              />
                              <div>
                                <strong className="block text-xs text-[#32271f]">
                                  {product.name}
                                </strong>
                                <span className="text-[10px] text-[#9e8c80]">
                                  {product.category}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#6F4E37]">
                            {formatRupiah(product.price)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F3E8E2] bg-[#FFFDF9] px-2 py-1">
                              <button
                                type="button"
                                onClick={() => void onAdjustStock(product, -1)}
                                disabled={product.stock_stand <= 0}
                                className="grid h-5 w-5 place-items-center rounded-full bg-[#f7eee8] text-[#6F4E37] disabled:opacity-40"
                                aria-label={`Kurangi stok ${product.name}`}
                              >
                                <Minus size={11} />
                              </button>
                              <span
                                className={`min-w-12 text-center text-[11px] font-semibold ${
                                  product.stock_stand <= 5
                                    ? "text-[#E11D48]"
                                    : "text-[#568261]"
                                }`}
                              >
                                {product.stock_stand} pcs
                              </span>
                              <button
                                type="button"
                                onClick={() => void onAdjustStock(product, 1)}
                                className="grid h-5 w-5 place-items-center rounded-full bg-[#6F4E37] text-white"
                                aria-label={`Tambah stok ${product.name}`}
                              >
                                <Plus size={11} />
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                void onToggleProduct(product, "is_po_open")
                              }
                              className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
                                product.is_po_open
                                  ? "bg-[#edf5ee] text-[#568261] hover:bg-[#e1efe3]"
                                  : "bg-[#f1edeb] text-[#8d7b6e] hover:bg-[#e6dfdb]"
                              }`}
                            >
                              {product.is_po_open ? "Buka PO" : "Tutup PO"}
                            </button>
                          </td>
                          <td className="max-w-[240px] px-4 py-3.5 text-[11px] text-[#6d5b4e]">
                            {parsed.poNote ? (
                              <span className="block truncate" title={parsed.poNote}>
                                {parsed.poNote}
                              </span>
                            ) : (
                              <span className="text-[#b1a195]">
                                Belum ada catatan
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                void onToggleProduct(product, "is_signature")
                              }
                              className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
                                product.is_signature
                                  ? "bg-[#FFE4E6] text-[#E11D48]"
                                  : "bg-[#f1edeb] text-[#8d7b6e]"
                              }`}
                            >
                              {product.is_signature ? "Signature" : "Reguler"}
                            </button>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => openEditProduct(product)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#F3E8E2] px-3 py-1.5 text-[11px] font-semibold text-[#6F4E37] transition hover:bg-[#faf6f2]"
                              >
                                <Pencil size={12} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteProduct(product)}
                                className="grid h-8 w-8 place-items-center rounded-lg border border-[#FFE4E6] text-[#E11D48] transition hover:bg-[#FFF1F2]"
                                aria-label={`Hapus ${product.name}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!products.length && (
                  <Empty text="Belum ada produk. Tambahkan menu dessert pertamamu." />
                )}
              </div>
            </div>
          )}

          {activeTab === "Pesan" && (
            <div className="grid max-w-full gap-5 lg:grid-cols-[320px_1fr]">
              <div className="min-w-0 overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
                <div className="border-b border-[#F3E8E2] px-5 py-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg text-[#4b382c]">
                      Percakapan Masuk
                    </h2>
                    <span className="rounded-full bg-[#faf3ed] px-2.5 py-1 text-[10px] font-semibold text-[#8B5A2B]">
                      {chatSource === "supabase" ? "Supabase" : "Lokal"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#9a897e]">
                    Pilih pelanggan untuk melihat &amp; membalas pesan.
                  </p>
                </div>

                <div className="divide-y divide-[#f4efeb]">
                  {chatThreads.map((thread) => {
                    const isSelected =
                      activeThread?.sessionId === thread.sessionId;
                    const lastMsg =
                      thread.messages[thread.messages.length - 1];
                    return (
                      <button
                        type="button"
                        key={thread.sessionId}
                        onClick={() => setSelectedSessionId(thread.sessionId)}
                        className={`w-full px-5 py-3.5 text-left transition ${
                          isSelected ? "bg-[#faf2ec]" : "hover:bg-[#fcfaf8]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="truncate text-xs text-[#32271f]">
                            {thread.customerName}
                          </strong>
                          {!thread.hasAdminReply &&
                            thread.messages.some(
                              (m) => m.sender === "customer"
                            ) && (
                              <span className="rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[9px] font-bold text-[#E11D48]">
                                Perlu Balas
                              </span>
                            )}
                        </div>
                        <span className="mt-0.5 block text-[10px] text-[#8B5A2B]">
                          {thread.customerContact}
                          {thread.orderCode ? ` · ${thread.orderCode}` : ""}
                        </span>
                        {lastMsg && (
                          <p className="mt-1 truncate text-[11px] text-[#8d7b6e]">
                            {lastMsg.message}
                          </p>
                        )}
                      </button>
                    );
                  })}
                  {!chatThreads.length && (
                    <Empty text="Belum ada pesan masuk dari pelanggan." />
                  )}
                </div>
              </div>

              <div className="flex min-h-[440px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
                {activeThread ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3E8E2] px-5 py-4">
                      <div>
                        <h3 className="font-serif text-lg text-[#4b382c]">
                          {activeThread.customerName}
                        </h3>
                        <p className="text-[11px] text-[#8c786a]">
                          Kontak: {activeThread.customerContact}
                          {activeThread.orderCode
                            ? ` · Kode Pesanan: ${activeThread.orderCode}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 space-y-3 overflow-y-auto bg-[#FFFDF9] p-5">
                      {activeThread.messages.map((msg) => {
                        const isAdmin = msg.sender === "admin";
                        const isBot = msg.sender === "bot";
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs leading-5 ${
                                isAdmin
                                  ? "bg-[#6F4E37] text-white"
                                  : isBot
                                    ? "border border-[#FFE4E6] bg-[#FFF8F8] text-[#6d454d]"
                                    : "border border-[#F3E8E2] bg-white text-[#32271f]"
                              }`}
                            >
                              <span
                                className={`mb-1 block text-[10px] font-bold ${
                                  isAdmin
                                    ? "text-white/85"
                                    : isBot
                                      ? "text-[#E11D48]"
                                      : "text-[#8B5A2B]"
                                }`}
                              >
                                {isAdmin
                                  ? "Admin Sweetly"
                                  : isBot
                                    ? "Asisten Sweetly / FAQ"
                                    : activeThread.customerName}
                              </span>
                              <p className="whitespace-pre-line">
                                {msg.message}
                              </p>
                              <span
                                className={`mt-1 block text-[9px] ${
                                  isAdmin ? "text-white/70" : "text-[#9a877a]"
                                }`}
                              >
                                {formatTimeLabel(msg.created_at)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleSendReply}
                      className="flex flex-wrap gap-2 border-t border-[#F3E8E2] bg-white p-3.5 sm:flex-nowrap sm:p-4"
                    >
                      <input
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder={`Balas pesan ke ${activeThread.customerName}...`}
                        className="field min-w-0 flex-1 rounded-full px-4 py-2.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || !replyDraft.trim()}
                        className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#6F4E37] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#563b29] disabled:opacity-50 sm:w-auto"
                      >
                        <Send size={14} /> Kirim Balasan
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="grid flex-1 place-content-center p-8 text-center">
                    <MessageCircle
                      size={30}
                      className="mx-auto text-[#ba8c73]"
                    />
                    <p className="mt-3 font-serif text-xl text-[#4b382c]">
                      Belum ada percakapan dipilih
                    </p>
                    <p className="mt-1 text-xs text-[#8f7d70]">
                      Pesan dari widget Chat Admin di halaman pelanggan akan
                      muncul di sini.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "Pemasok" && (
            <div className="max-w-full overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
              <div className="border-b border-[#F3E8E2] px-5 py-4">
                <h2 className="font-serif text-lg text-[#4b382c]">
                  Bahan Baku &amp; Pemasok
                </h2>
                <p className="text-[11px] text-[#9a897e]">
                  Catat pemasok bahan baku, status ketersediaan, dan tanggal
                  order terakhir.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                    <tr>
                      <th className="px-5 py-3">Nama Pemasok</th>
                      <th className="px-4 py-3">Bahan Baku</th>
                      <th className="px-4 py-3">Kontak</th>
                      <th className="px-4 py-3">Status Stok</th>
                      <th className="px-4 py-3">Terakhir Pesan</th>
                      <th className="px-5 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers.map((supplier) => (
                      <tr
                        key={supplier.id}
                        className="border-t border-[#f4efeb] text-xs"
                      >
                        <td className="px-5 py-3.5 font-semibold text-[#32271f]">
                          {supplier.supplier_name}
                        </td>
                        <td className="px-4 py-3.5 text-[#5c4a3e]">
                          {supplier.ingredient_name}
                        </td>
                        <td className="px-4 py-3.5 text-[#7a685b]">
                          {supplier.contact_phone}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                              supplier.stock_status === "Aman"
                                ? "bg-[#edf5ee] text-[#568261]"
                                : supplier.stock_status === "Menipis"
                                  ? "bg-[#fff3e4] text-[#b58037]"
                                  : "bg-[#FFE4E6] text-[#E11D48]"
                            }`}
                          >
                            {supplier.stock_status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#7a685b]">
                          {formatDateLabel(supplier.last_order_date)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEditSupplier(supplier)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#F3E8E2] px-3 py-1.5 text-[11px] font-semibold text-[#6F4E37] transition hover:bg-[#faf6f2]"
                            >
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteSupplier(supplier)}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-[#FFE4E6] text-[#E11D48] transition hover:bg-[#FFF1F2]"
                              aria-label={`Hapus ${supplier.supplier_name}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!suppliers.length && (
                  <Empty text="Belum ada data pemasok. Tambahkan pemasok bahan baku pertamamu." />
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {productModalOpen && (
        <Modal
          title={editingProductId ? "Edit Produk Sweetly" : "Tambah Produk Baru"}
          subtitle="Lengkapi detail menu dessert, stok stand, serta catatan jadwal batch PO."
          onClose={() => setProductModalOpen(false)}
        >
          <form
            onSubmit={handleProductSubmit}
            className="grid max-h-[72vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2"
          >
            <label className="field-label">
              Nama menu
              <input
                required
                value={productForm.name}
                onChange={(e) =>
                  setProductForm({ ...productForm, name: e.target.value })
                }
                className="field-control"
                placeholder="Contoh: Chocolate Brownies"
              />
            </label>

            <label className="field-label">
              Kategori
              <input
                required
                list="dessert-categories"
                value={productForm.category}
                onChange={(e) =>
                  setProductForm({ ...productForm, category: e.target.value })
                }
                className="field-control"
                placeholder="Pilih atau ketik kategori"
              />
              <datalist id="dessert-categories">
                {categorySuggestions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </label>

            <label className="field-label">
              Harga (Rp)
              <input
                required
                min="0"
                type="number"
                value={productForm.price}
                onChange={(e) =>
                  setProductForm({ ...productForm, price: e.target.value })
                }
                className="field-control"
              />
            </label>

            <label className="field-label">
              Stok stand
              <input
                required
                min="0"
                type="number"
                value={productForm.stock_stand}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    stock_stand: e.target.value,
                  })
                }
                className="field-control"
              />
            </label>

            <div className="sm:col-span-2 space-y-2.5">
              <label className="field-label">
                URL atau Path Foto Produk
                <input
                  value={productForm.image_url}
                  onChange={(e) => {
                    setFailedPreviewUrl(null);
                    setProductForm({
                      ...productForm,
                      image_url: e.target.value,
                    });
                  }}
                  className="field-control"
                  placeholder="https://images.unsplash.com/... atau /images/brownies.jpg"
                />
              </label>

              <p className="text-[10px] leading-4 text-[#8c786a]">
                Mendukung URL gambar eksternal (HTTPS) maupun path lokal dari
                folder <code className="rounded bg-[#faf3ed] px-1">public/</code>{" "}
                (misal: <code className="rounded bg-[#faf3ed] px-1">/images/menu.jpg</code>).
                Kosongkan untuk memakai gambar default kategori.
              </p>

              {(() => {
                const normalizedPreview = normalizeImageUrl(
                  productForm.image_url
                );
                const isUsingFallback =
                  !normalizedPreview || failedPreviewUrl === normalizedPreview;
                const previewSrc = isUsingFallback
                  ? getFallbackImage(productForm.category)
                  : normalizedPreview;

                return (
                  <div className="flex items-center gap-3.5 rounded-2xl border border-[#F3E8E2] bg-[#faf3ed] p-3">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#e7d6cb] bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewSrc}
                        alt={productForm.name || "Preview foto dessert"}
                        onError={() => {
                          if (normalizedPreview) {
                            setFailedPreviewUrl(normalizedPreview);
                          }
                        }}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 text-[11px]">
                      <strong className="block text-[#4b382c]">
                        Preview Foto Produk
                      </strong>
                      {!normalizedPreview ? (
                        <span className="mt-0.5 block text-[#8c786a]">
                          Menampilkan foto default untuk kategori{" "}
                          <strong>{productForm.category}</strong>.
                        </span>
                      ) : failedPreviewUrl === normalizedPreview ? (
                        <span className="mt-0.5 block font-medium text-[#E11D48]">
                          URL/path foto gagal dimuat — periksa kembali URL atau
                          path lokalnya. Menampilkan gambar cadangan sementara.
                        </span>
                      ) : (
                        <span className="mt-0.5 block truncate text-[#568261]">
                          Foto berhasil dimuat ({normalizedPreview})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            <label className="field-label sm:col-span-2">
              Deskripsi singkat
              <textarea
                value={productForm.description}
                onChange={(e) =>
                  setProductForm({
                    ...productForm,
                    description: e.target.value,
                  })
                }
                className="field-control min-h-16"
                placeholder="Ceritakan rasa dan tekstur dessert..."
              />
            </label>

            <label className="field-label sm:col-span-2">
              Catatan Jadwal / Batch PO (opsional)
              <input
                value={productForm.po_note}
                onChange={(e) =>
                  setProductForm({ ...productForm, po_note: e.target.value })
                }
                className="field-control"
                placeholder="Contoh: Batch terbaru — estimasi siap akhir pekan, info pasti via WA/Chat"
              />
            </label>

            <div className="flex flex-wrap gap-5 pt-1 sm:col-span-2">
              <label className="flex items-center gap-2 text-xs text-[#4b382c]">
                <input
                  type="checkbox"
                  checked={productForm.is_po_open}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      is_po_open: e.target.checked,
                    })
                  }
                />
                Buka Pre-Order (PO)
              </label>
              <label className="flex items-center gap-2 text-xs text-[#4b382c]">
                <input
                  type="checkbox"
                  checked={productForm.is_signature}
                  onChange={(e) =>
                    setProductForm({
                      ...productForm,
                      is_signature: e.target.checked,
                    })
                  }
                />
                Signature
              </label>
            </div>

            <button
              type="submit"
              disabled={savingProduct}
              className="mt-2 rounded-xl bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#563b29] disabled:opacity-60 sm:col-span-2"
            >
              {savingProduct ? "Menyimpan..." : "Simpan Produk"}
            </button>
          </form>
        </Modal>
      )}

      {supplierModalOpen && (
        <Modal
          title={editingSupplierId ? "Edit Pemasok" : "Tambah Pemasok"}
          subtitle="Kelola pemasok bahan baku dan status persediaan Sweetly."
          onClose={() => setSupplierModalOpen(false)}
        >
          <form onSubmit={handleSupplierSubmit} className="space-y-3">
            <label className="field-label">
              Nama pemasok
              <input
                required
                value={supplierForm.supplier_name}
                onChange={(e) =>
                  setSupplierForm({
                    ...supplierForm,
                    supplier_name: e.target.value,
                  })
                }
                className="field-control"
                placeholder="Contoh: TBK Manis Jaya"
              />
            </label>

            <label className="field-label">
              Nama bahan baku
              <input
                required
                value={supplierForm.ingredient_name}
                onChange={(e) =>
                  setSupplierForm({
                    ...supplierForm,
                    ingredient_name: e.target.value,
                  })
                }
                className="field-control"
                placeholder="Contoh: Cokelat Compound & Bubuk Kakao"
              />
            </label>

            <label className="field-label">
              Nomor kontak
              <input
                required
                value={supplierForm.contact_phone}
                onChange={(e) =>
                  setSupplierForm({
                    ...supplierForm,
                    contact_phone: e.target.value,
                  })
                }
                className="field-control"
                placeholder="0812xxxxxxxx"
              />
            </label>

            <label className="field-label">
              Status stok
              <select
                value={supplierForm.stock_status}
                onChange={(e) =>
                  setSupplierForm({
                    ...supplierForm,
                    stock_status: e.target.value as StockStatus,
                  })
                }
                className="field-control"
              >
                {STOCK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>

            <label className="field-label">
              Tanggal pemesanan terakhir
              <input
                type="date"
                value={supplierForm.last_order_date}
                onChange={(e) =>
                  setSupplierForm({
                    ...supplierForm,
                    last_order_date: e.target.value,
                  })
                }
                className="field-control"
              />
            </label>

            <button
              type="submit"
              disabled={savingSupplier}
              className="mt-2 w-full rounded-xl bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#563b29] disabled:opacity-60"
            >
              {savingSupplier ? "Menyimpan..." : "Simpan Pemasok"}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="px-5 py-12 text-center text-xs text-[#a19083]">{text}</div>
  );
}
