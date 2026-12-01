"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CakeSlice,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Heart,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  X,
} from "lucide-react";
import { ChatWidget } from "@/components/ChatWidget";
import { Modal } from "@/components/Modal";
import { ProductImage } from "@/components/ProductImage";
import type { FaqPreset } from "@/lib/chatStorage";
import {
  DELIVERY_SHIPPING_FEE,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  formatDateLabel,
  formatRupiah,
  getDeliveryShippingFee,
  getOrderStatusLabel,
  parseOrderMeta,
  parseProductDescription,
  type CartMap,
  type ChatMessage,
  type CheckoutMethod,
  type Order,
  type PaymentMethod,
  type Product,
} from "@/lib/types";

export interface CheckoutPayload {
  customer_name: string;
  customer_phone: string;
  order_method: CheckoutMethod;
  pickup_date: string;
  payment_method: PaymentMethod;
  delivery_address: string;
  delivery_note: string;
}

interface CustomerShopProps {
  products: Product[];
  loading: boolean;
  cart: CartMap;
  chatMessages: ChatMessage[];
  chatSessionId: string;
  onChangeCart: (productId: string, delta: number) => void;
  onClearCart: () => void;
  onOpenAdminLogin: () => void;
  onSubmitOrder: (
    payload: CheckoutPayload
  ) => Promise<{
    orderCode?: string;
    subtotal?: number;
    shippingFee?: number;
    totalAmount?: number;
    error?: string;
  }>;
  onLookupOrders: (query: string) => Promise<{
    orders: Order[];
    itemsByOrder: Record<
      string,
      Array<{ productName: string; quantity: number; subtotal: number }>
    >;
    message?: string;
  }>;
  onSendChatMessage: (payload: {
    customer_name: string;
    customer_contact: string;
    order_code: string;
    message: string;
  }) => Promise<void>;
  onSelectChatFaq: (
    faq: FaqPreset,
    profile: {
      customer_name: string;
      customer_contact: string;
      order_code: string;
    }
  ) => Promise<void>;
}

export function CustomerShop({
  products,
  loading,
  cart,
  chatMessages,
  chatSessionId,
  onChangeCart,
  onClearCart,
  onOpenAdminLogin,
  onSubmitOrder,
  onLookupOrders,
  onSendChatMessage,
  onSelectChatFaq,
}: CustomerShopProps) {
  const [mobileNav, setMobileNav] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua Menu");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [createdOrderReceipt, setCreatedOrderReceipt] = useState<{
    orderCode: string;
    subtotal: number;
    shippingFee: number;
    totalAmount: number;
    method: CheckoutMethod;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [todayIso, setTodayIso] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderMethod, setOrderMethod] = useState<CheckoutMethod>("Stand");
  const [pickupDate, setPickupDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("QRIS");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");

  const [orderLookup, setOrderLookup] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [lookupResults, setLookupResults] = useState<Order[]>([]);
  const [lookupItems, setLookupItems] = useState<
    Record<
      string,
      Array<{ productName: string; quantity: number; subtotal: number }>
    >
  >({});

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(products.map((p) => p.category).filter(Boolean))
    );
    return ["Semua Menu", ...unique];
  }, [products]);

  const activeCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : "Semua Menu";

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return products.filter((p) => {
      const parsed = parseProductDescription(p.description);
      const matchCategory =
        activeCategory === "Semua Menu" || p.category === activeCategory;
      const matchSearch =
        !normalizedQuery ||
        `${p.name} ${parsed.description} ${parsed.poNote} ${p.category}`
          .toLowerCase()
          .includes(normalizedQuery);
      return matchCategory && matchSearch;
    });
  }, [products, activeCategory, query]);

  const cartLines = useMemo(
    () =>
      products
        .filter((p) => (cart[p.id] || 0) > 0)
        .map((p) => ({ product: p, quantity: cart[p.id] })),
    [products, cart]
  );

  const totalCartItems = useMemo(
    () => Object.values(cart).reduce((sum, count) => sum + count, 0),
    [cart]
  );

  const cartTotal = useMemo(
    () =>
      cartLines.reduce(
        (total, line) => total + Number(line.product.price) * line.quantity,
        0
      ),
    [cartLines]
  );

  const shippingFee = useMemo(
    () => getDeliveryShippingFee(orderMethod),
    [orderMethod]
  );

  const finalCheckoutTotal = cartTotal + shippingFee;

  const validationIssues = useMemo(() => {
    if (!cartLines.length) return [];

    if (orderMethod === "PO") {
      return cartLines
        .filter(({ product }) => !product.is_po_open)
        .map(({ product }) => `${product.name} sedang PO Tutup`);
    }

    if (orderMethod === "Stand") {
      return cartLines
        .filter(({ product, quantity }) => quantity > product.stock_stand)
        .map(({ product, quantity }) =>
          product.stock_stand <= 0
            ? `${product.name} stok stand habis (tersedia 0)`
            : `${product.name} melebihi stok stand (diminta ${quantity}, tersedia ${product.stock_stand})`
        );
    }

    return cartLines
      .filter(
        ({ product, quantity }) =>
          quantity > product.stock_stand && !product.is_po_open
      )
      .map(({ product }) =>
        product.stock_stand <= 0
          ? `${product.name} stok stand habis & PO Tutup`
          : `${product.name} stok stand tersisa ${product.stock_stand} pcs & PO Tutup`
      );
  }, [cartLines, orderMethod]);

  const deliveryUsesPoBatch = useMemo(() => {
    if (orderMethod !== "Delivery" || !cartLines.length) return false;
    return cartLines.some(
      ({ product, quantity }) =>
        quantity > product.stock_stand && product.is_po_open
    );
  }, [cartLines, orderMethod]);

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCheckoutError("");
    if (!cartLines.length) {
      setCheckoutError("Keranjang masih kosong.");
      return;
    }
    if (validationIssues.length > 0) {
      setCheckoutError(
        `Pesanan belum bisa diproses: ${validationIssues.join("; ")}.`
      );
      return;
    }
    if (orderMethod === "Delivery" && !deliveryAddress.trim()) {
      setCheckoutError("Alamat pengiriman wajib diisi untuk metode Delivery.");
      return;
    }
    if (orderMethod === "Stand" && !pickupDate) {
      setCheckoutError("Pilih tanggal ambil untuk pesanan Ready Stand.");
      return;
    }

    setSubmitting(true);
    const result = await onSubmitOrder({
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      order_method: orderMethod,
      pickup_date: pickupDate,
      payment_method: paymentMethod,
      delivery_address: deliveryAddress.trim(),
      delivery_note: deliveryNote.trim(),
    });
    setSubmitting(false);

    if (result.error) {
      setCheckoutError(result.error);
      return;
    }

    if (result.orderCode) {
      setCreatedOrderReceipt({
        orderCode: result.orderCode,
        subtotal: result.subtotal ?? cartTotal,
        shippingFee: result.shippingFee ?? shippingFee,
        totalAmount: result.totalAmount ?? finalCheckoutTotal,
        method: orderMethod,
      });
      onClearCart();
      setCustomerName("");
      setCustomerPhone("");
      setPickupDate("");
      setDeliveryAddress("");
      setDeliveryNote("");
      setCheckoutOpen(false);
      setCartOpen(false);
    }
  };

  const runLookup = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed) return;
    setLookupLoading(true);
    setLookupMessage("");
    const res = await onLookupOrders(trimmed);
    setLookupResults(res.orders);
    setLookupItems(res.itemsByOrder);
    setLookupMessage(res.message || "");
    setLookupLoading(false);
  };

  const handleLookupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runLookup(orderLookup);
  };

  const handleCopyCode = async () => {
    if (!createdOrderReceipt?.orderCode) return;
    try {
      await navigator.clipboard.writeText(createdOrderReceipt.orderCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#F3E8E2] bg-[#FFFDF9]/95 backdrop-blur">
        <div className="mx-auto flex h-[74px] max-w-[1280px] items-center justify-between px-4 sm:px-5 lg:px-10">
          <button
            type="button"
            className="flex items-center gap-2.5 text-left"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#6F4E37] text-white">
              <CakeSlice size={20} />
            </span>
            <span>
              <strong className="block font-serif text-[21px] leading-5 tracking-tight text-[#32271f]">
                Sweetly
              </strong>
              <small className="text-[9px] font-semibold tracking-[.22em] text-[#8B5A2B]">
                HOMEMADE DESSERT
              </small>
            </span>
          </button>

          <nav className="hidden items-center gap-7 text-[13px] font-medium text-[#66574d] md:flex">
            <a href="#menu" className="transition hover:text-[#6F4E37]">
              Menu
            </a>
            <a href="#cerita" className="transition hover:text-[#6F4E37]">
              Cerita Kami
            </a>
            <a href="#pesanan" className="transition hover:text-[#6F4E37]">
              Lacak Pesanan
            </a>
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1.5 text-[#6F4E37] transition hover:text-[#8B5A2B]"
            >
              <MessageCircle size={15} />
              <span>Chat Admin</span>
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative grid h-10 w-10 place-items-center rounded-full border border-[#F3E8E2] bg-white text-[#4b382c] transition hover:bg-[#faf3ef]"
              aria-label="Buka keranjang"
            >
              <ShoppingBag size={19} />
              {totalCartItems > 0 && (
                <span className="absolute -right-1 -top-1 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold text-white shadow-sm">
                  {totalCartItems}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileNav((prev) => !prev)}
              className="grid h-10 w-10 place-items-center rounded-full text-[#4b382c] md:hidden"
              aria-label="Toggle navigasi"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>

        {mobileNav && (
          <div className="flex flex-col gap-3 border-t border-[#F3E8E2] bg-[#FFFDF9] px-6 py-4 text-sm md:hidden">
            <a
              href="#menu"
              onClick={() => setMobileNav(false)}
              className="text-[#4b382c]"
            >
              Menu
            </a>
            <a
              href="#cerita"
              onClick={() => setMobileNav(false)}
              className="text-[#4b382c]"
            >
              Cerita Kami
            </a>
            <a
              href="#pesanan"
              onClick={() => setMobileNav(false)}
              className="text-[#4b382c]"
            >
              Lacak Pesanan
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileNav(false);
                setChatOpen(true);
              }}
              className="w-fit font-medium text-[#6F4E37]"
            >
              Chat Admin
            </button>
          </div>
        )}
      </header>

      <section className="hero-wrap relative mx-auto mt-6 grid max-w-[1280px] overflow-hidden rounded-[28px] border border-[#F3E8E2] bg-[#f8eee5] md:mx-6 md:min-h-[400px] lg:mx-auto lg:grid-cols-[1.05fr_.95fr]">
        <div className="relative z-10 flex flex-col justify-center px-7 py-11 sm:px-12 sm:py-12 lg:px-14 lg:py-14">
          <div className="mb-4 flex w-fit items-center gap-2 rounded-full border border-[#e8d5c8] bg-white/80 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-[#8B5A2B]">
            <Sparkles size={13} className="text-[#E11D48]" /> Sweetly · Homemade
            Dessert
          </div>
          <h1 className="max-w-[520px] font-serif text-[36px] leading-[1.08] tracking-[-.035em] text-[#4b3527] sm:text-[48px] lg:text-[54px]">
            Manisnya dessert{" "}
            <span className="italic text-[#8B5A2B]">fresh</span>, siap di setiap
            momenmu.
          </h1>
          <p className="mt-4 max-w-[460px] text-[14px] leading-7 text-[#78675b]">
            Setiap dessert Sweetly dibuat fresh dari dapur rumahan dengan bahan
            pilihan. Tersedia melalui <strong>Ready Stand</strong>,{" "}
            <strong>Delivery (Diantar)</strong>, maupun{" "}
            <strong>Pre-Order (PO) per batch</strong> sesuai kebutuhanmu.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href="#menu"
              className="inline-flex items-center gap-2 rounded-full bg-[#6F4E37] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#6F4E37]/15 transition hover:-translate-y-0.5 hover:bg-[#563b29]"
            >
              Lihat Menu <ArrowRight size={16} />
            </a>
          </div>
        </div>

        <div className="hero-image relative min-h-[260px] md:min-h-[360px] lg:min-h-[400px]">
          <div className="absolute inset-0 bg-gradient-to-r from-[#f8eee5] via-transparent to-transparent lg:w-1/3" />
          <div className="absolute bottom-5 left-5 z-10 rounded-2xl border border-white/80 bg-white/90 px-4 py-3 shadow-lg backdrop-blur sm:bottom-8 sm:left-8">
            <div className="flex items-center gap-2 text-[#E11D48]">
              <Heart size={13} fill="currentColor" />
              <span className="text-[10px] font-bold uppercase tracking-[.14em]">
                Fresh Daily Batch
              </span>
            </div>
            <p className="mt-1 font-serif text-[16px] text-[#4d382b]">
              Stand · Delivery · Pre-Order
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-3 px-5 py-6 sm:grid-cols-4 lg:px-10">
        <Feature
          icon={<Store size={19} />}
          title="Ready Stand"
          desc="Langsung ambil saat stok tersedia"
        />
        <Feature
          icon={<Truck size={19} />}
          title="Delivery (Diantar)"
          desc="Antar ke alamatmu dengan aman"
        />
        <Feature
          icon={<CalendarClock size={19} />}
          title="Pre-Order per Batch"
          desc="Jadwal fleksibel sesuai produksi"
        />
        <Feature
          icon={<BadgeCheck size={19} />}
          title="Homemade Premium"
          desc="Dibuat fresh tanpa pengawet"
        />
      </div>

      <section
        id="menu"
        className="mx-auto max-w-[1280px] scroll-mt-24 px-5 pb-16 pt-8 lg:px-10"
      >
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#8B5A2B]">
              <span className="h-px w-7 bg-[#d4a28c]" />
              Katalog Sweetly
            </div>
            <h2 className="font-serif text-[34px] tracking-tight text-[#49362a] sm:text-[40px]">
              Menu <span className="italic text-[#8B5A2B]">favorit</span> hari ini
            </h2>
            <p className="mt-2 text-sm text-[#89776a]">
              Cek stok Ready Stand dan status buka/tutup Pre-Order per batch.
            </p>
          </div>

          <div className="relative w-full sm:w-[290px]">
            <Search
              size={17}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#aa9484]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari dessert atau kategori..."
              className="field w-full rounded-full py-3 pl-11 pr-4 text-sm"
            />
          </div>
        </div>

        <div className="mt-7 flex gap-2 overflow-x-auto pb-2">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`whitespace-nowrap rounded-full px-5 py-2.5 text-xs font-semibold transition ${
                activeCategory === cat
                  ? "bg-[#6F4E37] text-white shadow-md shadow-[#6F4E37]/15"
                  : "border border-[#F3E8E2] bg-white text-[#806e61] hover:border-[#8B5A2B]/40"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-[360px] animate-pulse rounded-[22px] bg-[#f6eee8]"
              />
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                quantity={cart[product.id] || 0}
                onAdd={() => onChangeCart(product.id, 1)}
                onSubtract={() => onChangeCart(product.id, -1)}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-[#e8d8cd] bg-white px-5 py-16 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#faf0e9] text-[#8B5A2B]">
              <CakeSlice size={25} />
            </span>
            <h3 className="mt-4 font-serif text-2xl text-[#4b382c]">
              {products.length ? "Menu belum ditemukan" : "Menu sedang disiapkan"}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#8e7c70]">
              {products.length
                ? "Coba kata kunci atau pilih kategori lainnya."
                : "Sebentar lagi pilihan dessert Sweetly hadir di sini."}
            </p>
          </div>
        )}
      </section>

      <section id="cerita" className="scroll-mt-20 bg-[#f8f0e9] py-14">
        <div className="mx-auto grid max-w-[1100px] gap-8 px-5 md:grid-cols-[.9fr_1.1fr] md:items-center lg:px-10">
          <div className="story-image min-h-[260px] rounded-[28px] border border-[#F3E8E2]" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8B5A2B]">
              Cerita Sweetly
            </p>
            <h2 className="mt-3 font-serif text-[32px] leading-tight text-[#4a372b] sm:text-[36px]">
              Dari dapur rumahan,
              <br />
              <span className="italic text-[#8B5A2B]">untuk momen manismu.</span>
            </h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-[#806d5f]">
              Di <strong>Sweetly</strong>, setiap brownies, cake, pudding, dan
              dessert box diracik dalam batch kecil agar rasa dan teksturnya
              selalu segar. Pesan langsung stok di stand, minta antar lewat
              Delivery, atau ikut batch Pre-Order kami.
            </p>
            <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-[#6F4E37]">
              <Heart size={15} className="text-[#E11D48]" fill="currentColor" />
              Sweetly · Homemade Dessert
            </div>
          </div>
        </div>
      </section>

      <section
        id="pesanan"
        className="mx-auto max-w-[1080px] scroll-mt-20 px-5 py-16 lg:px-10"
      >
        <div className="rounded-[28px] border border-[#F3E8E2] bg-white p-6 shadow-[0_12px_40px_-32px_#614432] sm:p-9">
          <div className="grid gap-6 md:grid-cols-[.8fr_1.2fr] md:items-start">
            <div>
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f8eee8] text-[#6F4E37]">
                <Package size={21} />
              </div>
              <h2 className="font-serif text-3xl text-[#49362a]">
                Lacak{" "}
                <span className="italic text-[#8B5A2B]">pesananmu</span>
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#88766a]">
                Masukkan kode pesanan Sweetly (contoh: SWT-2026001) atau nomor
                WhatsApp yang kamu gunakan saat checkout.
              </p>
            </div>

            <div>
              <form
                onSubmit={handleLookupSubmit}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  value={orderLookup}
                  onChange={(e) => setOrderLookup(e.target.value)}
                  placeholder="Contoh: SWT-2026001 atau 0812..."
                  className="field min-w-0 flex-1 rounded-full px-5 py-3.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="rounded-full bg-[#6F4E37] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#563b29] disabled:opacity-60"
                >
                  {lookupLoading ? "Mencari..." : "Cek Pesanan"}
                </button>
              </form>

              {lookupMessage && (
                <p className="mt-3 text-xs text-[#96664e]">{lookupMessage}</p>
              )}

              {lookupResults.length > 0 && (
                <div className="mt-4 grid gap-3">
                  {lookupResults.map((order) => (
                    <OrderStatusCard
                      key={order.id}
                      order={order}
                      items={lookupItems[order.id] || []}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#49372b] text-white">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-5 px-5 py-9 sm:flex-row sm:items-center lg:px-10">
          <div>
            <strong className="font-serif text-xl">Sweetly</strong>
            <p className="mt-0.5 text-[10px] tracking-[.2em] text-[#dda991]">
              HOMEMADE DESSERT
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#eadbd1]">
            <span>Ready Stand · Delivery · Pre-Order</span>
            <span className="h-1 w-1 rounded-full bg-[#dcae96]" />
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="hover:text-white"
            >
              Chat Admin
            </button>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-[#bda99d]">
            <span>© 2026 Sweetly · Homemade Dessert</span>
            <span>·</span>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="underline-offset-2 transition hover:text-[#eadbd1] hover:underline"
            >
              Akses Admin
            </button>
          </div>
        </div>
      </footer>

      {cartOpen && (
        <>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 z-40 bg-[#261b14]/35"
            aria-label="Tutup keranjang"
          />
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[430px] flex-col bg-[#FFFDF9] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F3E8E2] px-6 py-5">
              <div>
                <h2 className="font-serif text-2xl text-[#4b382c]">
                  Keranjang Sweetly
                </h2>
                <p className="text-xs text-[#8c796c]">
                  {cartLines.length} pilihan dessert ({totalCartItems} item)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full bg-[#f7eee8] text-[#725948]"
                aria-label="Tutup panel keranjang"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartLines.length > 0 ? (
                <div className="space-y-3">
                  {cartLines.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="flex gap-3 rounded-2xl border border-[#F3E8E2] bg-white p-3"
                    >
                      <ProductImage
                        src={product.image_url}
                        category={product.category}
                        alt={product.name}
                        className="h-[76px] w-[80px] shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#32271f]">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8B5A2B]">
                          {formatRupiah(product.price)}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                          <span className="rounded-full bg-[#FAF2EC] px-2 py-0.5 text-[#6F4E37]">
                            Stok stand: {product.stock_stand}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 ${
                              product.is_po_open
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-[#f3ece8] text-[#8d7b6e]"
                            }`}
                          >
                            {product.is_po_open ? "Buka PO" : "PO Tutup"}
                          </span>
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onChangeCart(product.id, -1)}
                            className="grid h-6 w-6 place-items-center rounded-full border border-[#eadbd2] text-[#6F4E37]"
                            aria-label={`Kurangi ${product.name}`}
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-5 text-center text-xs font-semibold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onChangeCart(product.id, 1)}
                            className="grid h-6 w-6 place-items-center rounded-full border border-[#eadbd2] text-[#6F4E37]"
                            aria-label={`Tambah ${product.name}`}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>
                      <strong className="text-xs font-semibold text-[#4b382c]">
                        {formatRupiah(Number(product.price) * quantity)}
                      </strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid h-full place-content-center text-center">
                  <ShoppingBag className="mx-auto text-[#ba8c73]" size={32} />
                  <p className="mt-3 font-serif text-xl text-[#4b382c]">
                    Keranjangmu masih kosong
                  </p>
                  <p className="mt-1 text-xs text-[#8f7d70]">
                    Yuk, pilih dessert Sweetly favoritmu!
                  </p>
                </div>
              )}
            </div>

            {cartLines.length > 0 && (
              <div className="border-t border-[#F3E8E2] bg-white p-5">
                <div className="flex justify-between text-sm">
                  <span className="text-[#89776a]">Total Belanja</span>
                  <strong className="text-base text-[#4b382c]">
                    {formatRupiah(cartTotal)}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTodayIso(new Date().toISOString().slice(0, 10));
                    setCheckoutError("");
                    setCartOpen(false);
                    setCheckoutOpen(true);
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#6F4E37] py-3.5 text-sm font-semibold text-white transition hover:bg-[#563b29]"
                >
                  Lanjut Checkout <ArrowRight size={16} />
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      {checkoutOpen && (
        <Modal
          title="Checkout Sweetly"
          subtitle="Pilih metode pemesanan (Ambil di Stand, Pre-Order, atau Delivery) dan metode pembayaran."
          onClose={() => setCheckoutOpen(false)}
          maxWidthClass="max-w-[540px]"
        >
          <div className="mb-4 space-y-1.5 rounded-2xl border border-[#F3E8E2] bg-[#faf2ec] p-4 text-xs">
            <div className="flex justify-between text-[#7a6456]">
              <span>Subtotal Produk ({totalCartItems} item)</span>
              <span className="font-semibold text-[#4b382c]">
                {formatRupiah(cartTotal)}
              </span>
            </div>
            {orderMethod === "Delivery" && (
              <div className="flex justify-between text-[#7a6456]">
                <span>Ongkos Kirim (Delivery)</span>
                <span className="font-semibold text-[#6F4E37]">
                  {formatRupiah(shippingFee)}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between border-t border-[#e8d7cc] pt-2">
              <span className="font-semibold text-[#593d2b]">
                Total Pembayaran
              </span>
              <strong className="text-lg text-[#593d2b]">
                {formatRupiah(finalCheckoutTotal)}
              </strong>
            </div>
          </div>

          {validationIssues.length > 0 && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#FFE4E6] bg-[#FFF1F2] p-3.5 text-xs text-[#E11D48]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <div>
                <strong className="block font-semibold">
                  Periksa ketersediaan untuk metode {orderMethod}:
                </strong>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {validationIssues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {checkoutError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{checkoutError}</span>
            </div>
          )}

          <form
            onSubmit={handleCheckoutSubmit}
            className="max-h-[65vh] space-y-3.5 overflow-y-auto pr-1"
          >
            <div>
              <span className="field-label mb-2">Metode Pemesanan &amp; Pengiriman</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: "Stand",
                      label: "Ambil di Stand",
                      sub: "Stok ready hari ini",
                      icon: <Store size={15} />,
                    },
                    {
                      id: "PO",
                      label: "Pre-Order (PO)",
                      sub: "Batch fleksibel",
                      icon: <CalendarClock size={15} />,
                    },
                    {
                      id: "Delivery",
                      label: "Delivery (Diantar)",
                      sub: "Kirim ke alamat",
                      icon: <Truck size={15} />,
                    },
                  ] as const
                ).map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    onClick={() => {
                      setOrderMethod(option.id);
                      setCheckoutError("");
                    }}
                    className={`rounded-2xl border p-3 text-left transition ${
                      orderMethod === option.id
                        ? "border-[#6F4E37] bg-[#faf2ec] text-[#4b382c] shadow-sm"
                        : "border-[#F3E8E2] bg-white text-[#7a685b] hover:border-[#cda893]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6F4E37]">
                      {option.icon}
                      <span className="truncate">{option.label}</span>
                    </div>
                    <span className="mt-1 block text-[10px] text-[#8c786a]">
                      {option.sub}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field-label">
                Nama lengkap
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="field-control"
                  placeholder="Nama penerima pesanan"
                />
              </label>

              <label className="field-label">
                Nomor WhatsApp
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="field-control"
                  placeholder="08xxxxxxxxxx"
                />
              </label>
            </div>

            {orderMethod === "Delivery" && (
              <div className="space-y-3 rounded-2xl border border-[#F3E8E2] bg-[#fcf7f3] p-3.5">
                <label className="field-label">
                  Alamat Pengiriman *
                  <textarea
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="field-control min-h-[72px]"
                    placeholder="Tulis nama jalan, nomor rumah, RT/RW, atau nama gedung..."
                  />
                </label>

                <label className="field-label">
                  Catatan / Patokan Alamat (opsional)
                  <input
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    className="field-control"
                    placeholder="Contoh: Pagar cokelat dekat minimarket / titip satpam"
                  />
                </label>

                <div className="flex items-start gap-2 rounded-xl bg-white px-3 py-2.5 text-[11px] leading-4 text-[#705542]">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-[#8B5A2B]" />
                  <span>
                    <strong>Info Ongkir:</strong> Biaya pengantaran Delivery flat{" "}
                    <strong>{formatRupiah(DELIVERY_SHIPPING_FEE)}</strong> dan
                    otomatis ditambahkan ke Total Pembayaran.
                    {deliveryUsesPoBatch &&
                      " Catatan: sebagian item menggunakan antrean batch PO karena stok stand sedang habis."}
                  </span>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="field-label">
                {orderMethod === "PO"
                  ? "Estimasi / Tentatif (menyesuaikan jadwal batch PO)"
                  : orderMethod === "Delivery"
                    ? "Tanggal Kirim Diinginkan (opsional)"
                    : "Tanggal Ambil di Stand *"}
                <input
                  required={orderMethod === "Stand"}
                  type="date"
                  min={todayIso || undefined}
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="field-control"
                />
              </label>

              <label className="field-label">
                Metode pembayaran
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethod)
                  }
                  className="field-control"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {orderMethod === "PO" && (
              <p className="rounded-xl bg-[#faf3ee] px-3 py-2 text-[11px] leading-4 text-[#7d6555]">
                Jadwal <strong>Pre-Order (PO)</strong> fleksibel mengikuti batch
                produksi terbaru. Jika tanggal dikosongkan, tim Sweetly akan
                mengonfirmasi jadwal siap pastinya via WhatsApp atau Chat Admin.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || validationIssues.length > 0}
              className="mt-2 w-full rounded-full bg-[#6F4E37] py-3.5 text-sm font-semibold text-white transition hover:bg-[#563b29] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Menyimpan Pesanan..."
                : `Buat Pesanan · ${formatRupiah(finalCheckoutTotal)}`}
            </button>
          </form>
        </Modal>
      )}

      {createdOrderReceipt && (
        <Modal
          title="Pesanan Sweetly Berhasil Dibuat!"
          subtitle="Simpan kode pesanan berikut untuk memantau status pesananmu."
          onClose={() => setCreatedOrderReceipt(null)}
        >
          <div className="rounded-2xl border border-[#F3E8E2] bg-[#fcf5ef] p-5 text-center">
            <CheckCircle2 className="mx-auto text-emerald-600" size={36} />
            <p className="mt-3 text-xs text-[#8b7667]">
              Kode Pesanan Sweetly Anda
            </p>
            <strong className="mt-1 block font-mono text-2xl tracking-wide text-[#6F4E37]">
              {createdOrderReceipt.orderCode}
            </strong>
            <button
              type="button"
              onClick={handleCopyCode}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#e6d5c8] bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#6F4E37] transition hover:bg-[#faf2ec]"
            >
              <Copy size={12} />
              {copiedCode ? "Tersalin!" : "Salin Kode"}
            </button>

            <div className="mt-4 space-y-1 border-t border-[#ebd9ce] pt-3 text-left text-xs text-[#6d5b4e]">
              <div className="flex justify-between">
                <span>Subtotal Produk</span>
                <span>{formatRupiah(createdOrderReceipt.subtotal)}</span>
              </div>
              {createdOrderReceipt.shippingFee > 0 && (
                <div className="flex justify-between">
                  <span>Ongkos Kirim ({createdOrderReceipt.method})</span>
                  <span>{formatRupiah(createdOrderReceipt.shippingFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#ebd9ce] pt-1.5 font-bold text-[#4b382c]">
                <span>Total Pembayaran</span>
                <span>{formatRupiah(createdOrderReceipt.totalAmount)}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const targetCode = createdOrderReceipt.orderCode;
              setOrderLookup(targetCode);
              setCreatedOrderReceipt(null);
              void runLookup(targetCode);
              document
                .querySelector("#pesanan")
                ?.scrollIntoView({ behavior: "smooth" });
            }}
            className="mt-4 w-full rounded-full bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#563b29]"
          >
            Lacak Status Pesanan
          </button>
        </Modal>
      )}

      <ChatWidget
        open={chatOpen}
        onOpenChange={setChatOpen}
        sessionId={chatSessionId}
        messages={chatMessages}
        onSendCustomerMessage={onSendChatMessage}
        onSelectFaq={onSelectChatFaq}
      />
    </>
  );
}

function Feature({
  icon,
  title,
  desc,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#F3E8E2] bg-white px-3.5 py-3.5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f8eee8] text-[#8B5A2B]">
        {icon}
      </div>
      <div>
        <strong className="block text-xs text-[#513d30]">{title}</strong>
        <span className="mt-0.5 block text-[10px] text-[#9a8779]">{desc}</span>
      </div>
    </div>
  );
}

function ProductCard({
  product: p,
  quantity,
  onAdd,
  onSubtract,
}: {
  product: Product;
  quantity: number;
  onAdd: () => void;
  onSubtract: () => void;
}) {
  const { description, poNote } = parseProductDescription(p.description);
  const completelyUnavailable = p.stock_stand <= 0 && !p.is_po_open;

  return (
    <article className="group flex flex-col overflow-hidden rounded-[22px] border border-[#F3E8E2] bg-white transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_45px_-30px_#74523d]">
      <div className="relative aspect-[1.02] overflow-hidden bg-[#f6eee8]">
        <ProductImage
          src={p.image_url}
          category={p.category}
          alt={p.name}
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />

        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          {p.is_signature && (
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#FFE4E6] px-2.5 py-1 text-[10px] font-bold text-[#E11D48] shadow-sm">
              <Sparkles size={10} /> Signature
            </span>
          )}
          <span
            className={`inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm ${
              p.is_po_open
                ? "bg-white/95 text-[#6F4E37]"
                : "bg-[#6F4E37]/90 text-white"
            }`}
          >
            {p.is_po_open ? "Buka PO" : "PO Tutup"}
          </span>
        </div>

        <span className="absolute bottom-3 right-3 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold text-[#6F4E37] shadow-sm">
          {p.category}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate font-serif text-[18px] text-[#32271f]">
          {p.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 min-h-8 text-[11px] leading-4 text-[#8d7b6e]">
          {description ||
            "Dibuat fresh dengan bahan berkualitas oleh dapur Sweetly."}
        </p>

        {p.is_po_open && poNote && (
          <div className="mt-2.5 rounded-xl border border-[#F3E8E2] bg-[#faf3ed] px-2.5 py-1.5 text-[10px] leading-4 text-[#6F4E37]">
            <strong className="font-semibold">Batch PO:</strong> {poNote}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <strong className="block text-sm font-bold text-[#6F4E37]">
              {formatRupiah(p.price)}
            </strong>
            <span
              className={`mt-1 block text-[10px] font-medium ${
                p.stock_stand <= 5 ? "text-[#E11D48]" : "text-[#8e7c70]"
              }`}
            >
              {p.stock_stand > 0
                ? `Ready stand: ${p.stock_stand} pcs`
                : p.is_po_open
                  ? "Stand habis · Bisa PO"
                  : "Stok habis · PO Tutup"}
            </span>
          </div>

          {quantity > 0 ? (
            <div className="flex h-8 items-center gap-2 rounded-full bg-[#f7eee8] px-2">
              <button
                type="button"
                onClick={onSubtract}
                className="grid h-6 w-6 place-items-center rounded-full text-[#6F4E37] transition hover:bg-white"
                aria-label={`Kurangi ${p.name}`}
              >
                <Minus size={13} />
              </button>
              <span className="min-w-3 text-center text-xs font-semibold text-[#4b382c]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={onAdd}
                className="grid h-6 w-6 place-items-center rounded-full bg-[#6F4E37] text-white transition hover:bg-[#563b29]"
                aria-label={`Tambah ${p.name}`}
              >
                <Plus size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={completelyUnavailable}
              onClick={onAdd}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#6F4E37] text-white transition hover:scale-105 hover:bg-[#563b29] disabled:cursor-not-allowed disabled:bg-[#d8ccc3]"
              aria-label={`Tambah ${p.name} ke keranjang`}
              title={
                completelyUnavailable
                  ? "Stok stand habis dan PO sedang tutup"
                  : `Tambah ${p.name}`
              }
            >
              <Plus size={17} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function OrderStatusCard({
  order,
  items,
}: {
  order: Order;
  items: Array<{ productName: string; quantity: number; subtotal: number }>;
}) {
  const currentStep = ORDER_STATUSES.indexOf(
    order.order_status as (typeof ORDER_STATUSES)[number]
  );
  const meta = parseOrderMeta(order);
  const statusDisplayLabel = getOrderStatusLabel(
    order.order_status,
    meta.displayMethod
  );

  return (
    <div className="rounded-2xl border border-[#F3E8E2] bg-[#FFFDF9] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <strong className="font-mono text-xs font-bold text-[#6F4E37]">
              {order.order_code}
            </strong>
            <span className="rounded-full bg-[#f8eee8] px-2 py-0.5 text-[10px] font-semibold text-[#8B5A2B]">
              {meta.displayMethod === "Delivery"
                ? "Delivery (Diantar)"
                : meta.displayMethod === "Stand"
                  ? "Ambil di Stand"
                  : "Pre-Order (PO)"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#89776a]">
            {meta.customerName} ·{" "}
            {meta.isTentativePoDate
              ? "Jadwal tentatif (menyesuaikan batch PO)"
              : `${meta.isDelivery ? "Jadwal kirim" : "Jadwal ambil"} ${formatDateLabel(order.pickup_date)}`}
          </p>
        </div>

        <span className="rounded-full bg-[#f9eee6] px-3 py-1 text-[10px] font-semibold text-[#6F4E37]">
          {statusDisplayLabel}
        </span>
      </div>

      {meta.isDelivery && meta.deliveryAddress && (
        <div className="mt-2.5 rounded-xl bg-[#faf3ed] px-3 py-2 text-[11px] text-[#6d5b4e]">
          <strong>Alamat Delivery:</strong> {meta.deliveryAddress}
          {meta.deliveryNote ? ` (Patokan: ${meta.deliveryNote})` : ""}
        </div>
      )}

      <div className="mt-3 flex items-center">
        {ORDER_STATUSES.map((step, idx) => {
          const stepLabel = getOrderStatusLabel(step, meta.displayMethod);
          return (
            <div key={step} className="flex flex-1 items-center last:flex-none">
              <span
                title={stepLabel}
                className={`grid h-5 w-5 place-items-center rounded-full text-[9px] font-semibold ${
                  idx <= currentStep
                    ? "bg-[#6F4E37] text-white"
                    : "bg-[#f0e7e1] text-[#a28e7f]"
                }`}
              >
                {idx < currentStep ? <Check size={11} /> : idx + 1}
              </span>
              {idx < ORDER_STATUSES.length - 1 && (
                <span
                  className={`h-[2px] flex-1 ${
                    idx < currentStep ? "bg-[#8B5A2B]" : "bg-[#eee4dd]"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {items.length > 0 && (
        <div className="mt-3 space-y-1 border-t border-[#F3E8E2] pt-2.5 text-[11px] text-[#6d5b4e]">
          {items.map((it, idx) => (
            <div key={`${it.productName}-${idx}`} className="flex justify-between">
              <span>
                {it.productName} × {it.quantity}
              </span>
              <span>{formatRupiah(it.subtotal)}</span>
            </div>
          ))}
          {meta.isDelivery && (
            <div className="flex justify-between text-[#8B5A2B]">
              <span>Ongkos Kirim (Delivery)</span>
              <span>{formatRupiah(DELIVERY_SHIPPING_FEE)}</span>
            </div>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between border-t border-[#F3E8E2] pt-2 text-[11px]">
        <span className="text-[#8a7669]">
          {order.payment_status} · {order.payment_method}
        </span>
        <strong className="text-[#6F4E37]">
          {formatRupiah(order.total_amount)}
        </strong>
      </div>
    </div>
  );
}
