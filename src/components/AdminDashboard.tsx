"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CakeSlice,
  ChevronRight,
  Clock3,
  LogOut,
  Minus,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { Modal } from "@/components/Modal";
import { ProductImage } from "@/components/ProductImage";
import {
  BLANK_PRODUCT_FORM,
  BLANK_SUPPLIER_FORM,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PRESET_CATEGORIES,
  STOCK_STATUSES,
  formatDateLabel,
  formatRupiah,
  type BestSellerItem,
  type LoyalCustomer,
  type Order,
  type OrderItem,
  type Product,
  type ProductFormState,
  type StockStatus,
  type Supplier,
  type SupplierFormState,
} from "@/lib/types";

type AdminTab = "Ringkasan" | "Pesanan" | "Produk" | "Pemasok";

interface AdminDashboardProps {
  products: Product[];
  orders: Order[];
  orderItems: OrderItem[];
  suppliers: Supplier[];
  onLogout: () => void;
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
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: ReactNode }> = [
  { id: "Ringkasan", label: "Ringkasan", icon: <Box size={17} /> },
  { id: "Pesanan", label: "Pesanan", icon: <ShoppingBag size={17} /> },
  { id: "Produk", label: "Produk", icon: <CakeSlice size={17} /> },
  { id: "Pemasok", label: "Pemasok", icon: <Truck size={17} /> },
];

export function AdminDashboard({
  products,
  orders,
  orderItems,
  suppliers,
  onLogout,
  onSaveProduct,
  onDeleteProduct,
  onToggleProduct,
  onAdjustStock,
  onUpdateOrder,
  onSaveSupplier,
  onDeleteSupplier,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("Ringkasan");
  const [orderTypeFilter, setOrderTypeFilter] = useState("Semua");
  const [orderStatusFilter, setOrderStatusFilter] = useState("Semua Status");

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] =
    useState<ProductFormState>(BLANK_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(
    null
  );
  const [supplierForm, setSupplierForm] =
    useState<SupplierFormState>(BLANK_SUPPLIER_FORM);
  const [savingSupplier, setSavingSupplier] = useState(false);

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

  const totalRevenue = useMemo(
    () =>
      orders
        .filter(
          (o) => o.payment_status === "Lunas" || o.order_status === "Selesai"
        )
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0),
    [orders]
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
    orders.forEach((order) => {
      const phoneKey = order.customer_phone.trim();
      const current = map.get(phoneKey) || {
        name: order.customer_name,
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
  }, [orders]);

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        const matchType =
          orderTypeFilter === "Semua" || o.order_type === orderTypeFilter;
        const matchStatus =
          orderStatusFilter === "Semua Status" ||
          o.order_status === orderStatusFilter;
        return matchType && matchStatus;
      }),
    [orders, orderTypeFilter, orderStatusFilter]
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
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProductForm({
      name: product.name,
      category: product.category,
      description: product.description || "",
      price: String(product.price),
      stock_stand: String(product.stock_stand),
      is_po_open: product.is_po_open,
      is_signature: product.is_signature,
      image_url: product.image_url || "",
    });
    setProductModalOpen(true);
  };

  const handleProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    const ok = await onSaveProduct(
      {
        name: productForm.name.trim(),
        category: productForm.category.trim() || "Cake & Tart",
        description: productForm.description.trim(),
        price: Number(productForm.price),
        stock_stand: Math.max(0, Number(productForm.stock_stand)),
        is_po_open: productForm.is_po_open,
        is_signature: productForm.is_signature,
        image_url: productForm.image_url.trim(),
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
      value: String(orders.length),
      desc: `${orders.filter((o) => o.order_type === "PO").length} PO · ${
        orders.filter((o) => o.order_type === "Stand").length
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

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-[#32271f]">
      <aside className="fixed inset-y-0 left-0 hidden w-[244px] flex-col border-r border-[#F3E8E2] bg-white px-5 py-6 lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[#6F4E37] text-white">
            <CakeSlice size={19} />
          </span>
          <div>
            <strong className="block font-serif text-[17px] leading-5">
              crumb <span className="text-[#8B5A2B]">&amp; cream</span>
            </strong>
            <small className="text-[9px] tracking-[.16em] text-[#9c8879]">
              ADMIN STUDIO
            </small>
          </div>
        </div>

        <div className="mt-9 text-[9px] font-bold uppercase tracking-[.19em] text-[#ae9d90]">
          Navigasi Admin
        </div>

        <nav className="mt-3 space-y-1">
          {ADMIN_TABS.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#f7eee8] text-[#6F4E37]"
                  : "text-[#897b70] hover:bg-[#faf8f6]"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === "Pesanan" && orders.length > 0 && (
                <span className="ml-auto rounded-full bg-[#e6d4c8] px-2 py-0.5 text-[10px] text-[#6F4E37]">
                  {orders.length}
                </span>
              )}
              {tab.id === "Produk" && lowStockProducts.length > 0 && (
                <span className="ml-auto rounded-full bg-[#FFE4E6] px-2 py-0.5 text-[10px] text-[#E11D48]">
                  {lowStockProducts.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-auto rounded-2xl border border-[#F3E8E2] bg-[#faf3ed] p-4">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-[#E11D48]">
            <Sparkles size={16} />
          </span>
          <strong className="mt-3 block text-xs text-[#634c3c]">
            Sinkronisasi Real-Time
          </strong>
          <p className="mt-1 text-[10px] leading-4 text-[#948073]">
            Perubahan stok, pesanan, dan pemasok otomatis diperbarui langsung
            ke katalog pelanggan.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="mt-4 flex items-center gap-2 rounded-xl border border-[#F3E8E2] px-3.5 py-2.5 text-xs font-semibold text-[#6F4E37] transition hover:bg-[#faf5f1]"
        >
          <LogOut size={16} />
          Logout ke Toko
        </button>
      </aside>

      <div className="lg:pl-[244px]">
        <header className="sticky top-0 z-20 flex h-[66px] items-center justify-between border-b border-[#F3E8E2] bg-white/95 px-5 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f7eee8] text-[#6F4E37] lg:hidden">
              <CakeSlice size={18} />
            </span>
            <div>
              <p className="text-[10px] text-[#9a897d]">
                Selamat datang kembali,
              </p>
              <strong className="text-sm text-[#4d3b2e]">
                Admin Crumb &amp; Cream
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full bg-[#edf6ed] px-3 py-1.5 text-[10px] font-semibold text-[#568261] sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#64a375]" />
              Real-time Supabase
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center gap-2 rounded-full border border-[#F3E8E2] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#6F4E37] transition hover:bg-[#faf6f3]"
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </header>

        <div className="flex gap-1.5 overflow-x-auto border-b border-[#F3E8E2] bg-white px-4 py-2.5 lg:hidden">
          {ADMIN_TABS.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-semibold ${
                tab.id === activeTab
                  ? "bg-[#6F4E37] text-white"
                  : "border border-[#F3E8E2] text-[#88796e]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <main className="mx-auto max-w-[1400px] px-4 py-7 sm:px-8 sm:py-9">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#8B5A2B]">
                <span>Studio Admin</span>
                <ChevronRight size={12} />
                <span className="text-[#85766b]">{activeTab}</span>
              </div>
              <h1 className="mt-2 font-serif text-[30px] tracking-tight text-[#46352a] sm:text-[32px]">
                {activeTab === "Ringkasan"
                  ? "Dashboard Analitik"
                  : activeTab === "Pesanan"
                    ? "Manajemen Pesanan & Pembayaran"
                    : activeTab === "Produk"
                      ? "Manajemen Produk, Stok & PO"
                      : "Manajemen Bahan Baku & Pemasok"}
              </h1>
              <p className="mt-1 text-xs text-[#98867a]">
                Pantau performa penjualan, pesanan masuk, ketersediaan stand,
                dan stok bahan baku.
              </p>
            </div>

            {activeTab === "Produk" && (
              <button
                type="button"
                onClick={openAddProduct}
                className="flex items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-3 text-xs font-semibold text-white shadow-md shadow-[#6F4E37]/15 transition hover:bg-[#563b29]"
              >
                <Plus size={15} /> Tambah Produk
              </button>
            )}

            {activeTab === "Pemasok" && (
              <button
                type="button"
                onClick={openAddSupplier}
                className="flex items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-3 text-xs font-semibold text-white shadow-md shadow-[#6F4E37]/15 transition hover:bg-[#563b29]"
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
                <div className="rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="flex items-center justify-between border-b border-[#F3E8E2] px-5 py-4">
                    <div>
                      <h2 className="font-serif text-lg text-[#4b382c]">
                        Pesanan Terbaru
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[#9a897e]">
                        Transaksi PO dan Stand terkini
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
                        {orders.slice(0, 5).map((o) => (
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
                                {o.customer_name}
                              </strong>
                              <span className="mt-0.5 block text-[10px] text-[#a39386]">
                                {o.order_type} · Ambil{" "}
                                {formatDateLabel(o.pickup_date)}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 font-semibold text-[#4b382c]">
                              {formatRupiah(o.total_amount)}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="rounded-full bg-[#faf1e9] px-2.5 py-1 text-[10px] font-semibold text-[#6F4E37]">
                                {o.order_status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!orders.length && (
                      <Empty text="Belum ada pesanan masuk." />
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#F3E8E2] bg-white">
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
                <div className="rounded-2xl border border-[#F3E8E2] bg-white">
                  <div className="border-b border-[#F3E8E2] px-5 py-4">
                    <h2 className="font-serif text-lg text-[#4b382c]">
                      Pelanggan Loyal
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#9a897e]">
                      Rekap transaksi &amp; total belanja pelanggan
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

                <div className="rounded-2xl border border-[#F3E8E2] bg-white">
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3E8E2] px-5 py-4">
                <div>
                  <h2 className="font-serif text-lg text-[#4b382c]">
                    Daftar Pesanan Masuk
                  </h2>
                  <p className="text-[11px] text-[#9a897e]">
                    Filter berdasarkan tipe PO/Stand atau status pesanan.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={orderTypeFilter}
                    onChange={(e) => setOrderTypeFilter(e.target.value)}
                    className="rounded-full border border-[#F3E8E2] bg-white px-3.5 py-2 text-xs text-[#4b382c]"
                    aria-label="Filter tipe pesanan"
                  >
                    <option value="Semua">Semua Tipe</option>
                    <option value="PO">PO</option>
                    <option value="Stand">Stand</option>
                  </select>

                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="rounded-full border border-[#F3E8E2] bg-white px-3.5 py-2 text-xs text-[#4b382c]"
                    aria-label="Filter status pesanan"
                  >
                    <option value="Semua Status">Semua Status</option>
                    {ORDER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] text-left">
                  <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                    <tr>
                      <th className="px-4 py-3">Kode &amp; Tanggal</th>
                      <th className="px-4 py-3">Pelanggan</th>
                      <th className="px-4 py-3">Item Pesanan</th>
                      <th className="px-4 py-3">Tipe</th>
                      <th className="px-4 py-3">Ambil</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Pembayaran</th>
                      <th className="px-4 py-3">Status Pesanan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const orderedLines = itemsByOrderId.get(order.id) || [];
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
                          <td className="px-4 py-3.5">
                            <strong className="block font-medium text-[#32271f]">
                              {order.customer_name}
                            </strong>
                            <span className="mt-0.5 block text-[10px] text-[#9e8c80]">
                              {order.customer_phone}
                            </span>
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
                            <span className="rounded-full bg-[#f8f0ea] px-2.5 py-1 text-[10px] font-semibold text-[#6F4E37]">
                              {order.order_type}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-[11px]">
                            {formatDateLabel(order.pickup_date)}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#32271f]">
                            {formatRupiah(order.total_amount)}
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              value={order.payment_status}
                              onChange={(e) =>
                                void onUpdateOrder(
                                  order.id,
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
                                void onUpdateOrder(
                                  order.id,
                                  "order_status",
                                  e.target.value
                                )
                              }
                              className="rounded-lg border border-[#F3E8E2] bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              {ORDER_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {status}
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
            <div className="overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
              <div className="border-b border-[#F3E8E2] px-5 py-4">
                <h2 className="font-serif text-lg text-[#4b382c]">
                  Katalog Produk Dessert
                </h2>
                <p className="text-[11px] text-[#9a897e]">
                  Tambah, ubah, hapus produk, atur stok stand, dan toggle cepat
                  Open PO / Signature.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left">
                  <thead className="bg-[#fcfaf8] text-[10px] uppercase tracking-[.1em] text-[#a8998d]">
                    <tr>
                      <th className="px-5 py-3">Produk</th>
                      <th className="px-4 py-3">Harga</th>
                      <th className="px-4 py-3">Stok Stand</th>
                      <th className="px-4 py-3">Jadwal PO</th>
                      <th className="px-4 py-3">Signature</th>
                      <th className="px-5 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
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
                                ? "bg-[#edf5ee] text-[#568261]"
                                : "bg-[#f1edeb] text-[#8d7b6e]"
                            }`}
                          >
                            {product.is_po_open ? "Open PO" : "PO Tutup"}
                          </button>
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
                    ))}
                  </tbody>
                </table>
                {!products.length && (
                  <Empty text="Belum ada produk. Tambahkan menu dessert pertamamu." />
                )}
              </div>
            </div>
          )}

          {activeTab === "Pemasok" && (
            <div className="overflow-hidden rounded-2xl border border-[#F3E8E2] bg-white">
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
          title={editingProductId ? "Edit Produk" : "Tambah Produk Baru"}
          subtitle="Lengkapi detail menu dessert untuk ditampilkan di katalog."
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

            <label className="field-label sm:col-span-2">
              URL foto (Unsplash / HTTPS)
              <input
                value={productForm.image_url}
                onChange={(e) =>
                  setProductForm({ ...productForm, image_url: e.target.value })
                }
                className="field-control"
                placeholder="https://images.unsplash.com/..."
              />
            </label>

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
                className="field-control min-h-20"
                placeholder="Ceritakan rasa dan tekstur dessert..."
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
                Open PO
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
          subtitle="Kelola pemasok bahan baku dan status persediaan."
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
