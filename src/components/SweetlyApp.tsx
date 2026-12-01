"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CakeSlice, CircleHelp, X } from "lucide-react";
import { AdminDashboard } from "@/components/AdminDashboard";
import {
  AdminLoginModal,
  AdminLoginScreen,
} from "@/components/AdminLoginModal";
import { CustomerShop, type CheckoutPayload } from "@/components/CustomerShop";
import {
  CHAT_UPDATED_EVENT,
  FIRST_MESSAGE_AUTOREPLY,
  appendChatMessage,
  getActiveSupabaseChatTable,
  getOrCreateChatSessionId,
  loadChatMessages,
  type FaqPreset,
} from "@/lib/chatStorage";
import { supabase } from "@/lib/supabase";
import {
  composeOrderCustomerName,
  getDeliveryShippingFee,
  type CartMap,
  type ChatMessage,
  type DbOrderType,
  type Order,
  type OrderItem,
  type Product,
  type StockStatus,
  type Supplier,
} from "@/lib/types";

const ADMIN_SESSION_STORAGE_KEY = "sweetly_admin_session_v1";

function readStoredAdminSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY) === "authenticated";
  } catch {
    return false;
  }
}

function writeStoredAdminSession(authenticated: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (authenticated) {
      window.localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, "authenticated");
    } else {
      window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function fetchStudioData() {
  const [productsRes, ordersRes, itemsRes, suppliersRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("order_items").select("*"),
    supabase.from("suppliers").select("*").order("supplier_name"),
  ]);

  const error =
    productsRes.error ||
    ordersRes.error ||
    itemsRes.error ||
    suppliersRes.error;

  return {
    error,
    products: (productsRes.data || []) as Product[],
    orders: (ordersRes.data || []) as Order[],
    orderItems: (itemsRes.data || []) as OrderItem[],
    suppliers: (suppliersRes.data || []) as Supplier[],
  };
}

interface SweetlyAppProps {
  mode?: "shop" | "admin";
}

export function SweetlyApp({ mode = "shop" }: SweetlyAppProps) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const [view, setView] = useState<"shop" | "admin">("shop");
  const [authChecked, setAuthChecked] = useState(false);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [cart, setCart] = useState<CartMap>({});

  const [chatSessionId, setChatSessionId] = useState("session-default");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatSource, setChatSource] = useState<"supabase" | "local">("local");

  const refresh = useCallback(async () => {
    const result = await fetchStudioData();
    if (result.error) {
      setNotice(`Tidak dapat memuat data: ${result.error.message}`);
    } else {
      setProducts(result.products);
      setOrders(result.orders);
      setOrderItems(result.orderItems);
      setSuppliers(result.suppliers);
    }
    setLoading(false);
  }, []);

  const refreshChats = useCallback(async () => {
    const loaded = await loadChatMessages();
    setChatMessages(loaded.messages);
    setChatSource(loaded.source);
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      const hasAdminSession = readStoredAdminSession();
      const sid = getOrCreateChatSessionId();
      if (!active) return;

      if (hasAdminSession) {
        setAdminAuthenticated(true);
        setView("admin");
      }
      setAuthChecked(true);

      const [studioResult, chatResult] = await Promise.all([
        fetchStudioData(),
        loadChatMessages(),
      ]);
      if (!active) return;

      setChatSessionId(sid);
      setChatMessages(chatResult.messages);
      setChatSource(chatResult.source);

      if (studioResult.error) {
        setNotice(`Tidak dapat memuat data: ${studioResult.error.message}`);
      } else {
        setProducts(studioResult.products);
        setOrders(studioResult.orders);
        setOrderItems(studioResult.orderItems);
        setSuppliers(studioResult.suppliers);
      }
      setLoading(false);
    };

    void loadInitial();

    const channel = supabase
      .channel(`sweetly-realtime-${mode}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => void refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => void refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        () => void refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "suppliers" },
        () => void refresh()
      );

    const chatTable = getActiveSupabaseChatTable();
    if (chatTable) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: chatTable },
        () => void refreshChats()
      );
    }

    channel.subscribe();

    const handleChatEvent = () => {
      void refreshChats();
    };
    window.addEventListener(CHAT_UPDATED_EVENT, handleChatEvent);
    window.addEventListener("storage", handleChatEvent);

    return () => {
      active = false;
      window.removeEventListener(CHAT_UPDATED_EVENT, handleChatEvent);
      window.removeEventListener("storage", handleChatEvent);
      void supabase.removeChannel(channel);
    };
  }, [mode, refresh, refreshChats]);

  const handleChangeCart = useCallback((productId: string, delta: number) => {
    setCart((prev) => {
      const nextCount = (prev[productId] || 0) + delta;
      if (nextCount <= 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: nextCount };
    });
  }, []);

  const handleClearCart = useCallback(() => {
    setCart({});
  }, []);

  const handleSubmitOrder = async (
    payload: CheckoutPayload
  ): Promise<{
    orderCode?: string;
    subtotal?: number;
    shippingFee?: number;
    totalAmount?: number;
    error?: string;
  }> => {
    const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
    if (!entries.length) {
      return { error: "Keranjang belanja masih kosong." };
    }

    const { data: freshProducts, error: fetchError } = await supabase
      .from("products")
      .select("*")
      .in(
        "id",
        entries.map(([id]) => id)
      );

    if (fetchError || !freshProducts) {
      return {
        error: `Gagal memverifikasi stok produk: ${fetchError?.message || "Coba lagi."}`,
      };
    }

    const freshMap = new Map(
      (freshProducts as Product[]).map((p) => [p.id, p])
    );

    const lines: Array<{ product: Product; quantity: number }> = [];
    for (const [productId, quantity] of entries) {
      const product = freshMap.get(productId);
      if (!product) {
        return { error: "Ada menu di keranjang yang sudah tidak tersedia." };
      }

      if (payload.order_method === "PO" && !product.is_po_open) {
        return { error: `Menu "${product.name}" sedang berstatus PO Tutup.` };
      }

      if (
        payload.order_method === "Stand" &&
        quantity > product.stock_stand
      ) {
        return {
          error: `Stok stand "${product.name}" hanya tersisa ${product.stock_stand} pcs.`,
        };
      }

      if (
        payload.order_method === "Delivery" &&
        quantity > product.stock_stand &&
        !product.is_po_open
      ) {
        return {
          error: `Stok "${product.name}" tidak mencukupi (sisa ${product.stock_stand}) dan PO sedang tutup.`,
        };
      }

      lines.push({ product, quantity });
    }

    const allInStandStock = lines.every(
      ({ product, quantity }) => quantity <= product.stock_stand
    );

    const dbOrderType: DbOrderType =
      payload.order_method === "Stand"
        ? "Stand"
        : payload.order_method === "PO"
          ? "PO"
          : allInStandStock
            ? "Stand"
            : "PO";

    const isTentativePoDate =
      (payload.order_method === "PO" || dbOrderType === "PO") &&
      !payload.pickup_date;

    const effectiveDate =
      payload.pickup_date || new Date().toISOString().slice(0, 10);

    const encodedCustomerName = composeOrderCustomerName({
      customerName: payload.customer_name,
      method: payload.order_method,
      deliveryAddress: payload.delivery_address,
      deliveryNote: payload.delivery_note,
      isTentativePoDate,
    });

    const itemsSubtotal = lines.reduce(
      (sum, line) => sum + Number(line.product.price) * line.quantity,
      0
    );
    const shippingFee = getDeliveryShippingFee(payload.order_method);
    const totalAmount = itemsSubtotal + shippingFee;

    const year = new Date().getFullYear();
    const { count } = await supabase
      .from("orders")
      .select("*", { count: "exact", head: true });

    let nextSequence = (count || 0) + 1;
    let createdOrder: Order | null = null;
    let lastInsertError = "";

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const candidateCode =
        attempt === 0
          ? `SWT-${year}${String(nextSequence).padStart(3, "0")}`
          : `SWT-${year}${String(Date.now()).slice(-4)}${attempt}`;

      const { data, error } = await supabase
        .from("orders")
        .insert({
          order_code: candidateCode,
          customer_name: encodedCustomerName,
          customer_phone: payload.customer_phone,
          order_type: dbOrderType,
          pickup_date: effectiveDate,
          total_amount: totalAmount,
          payment_method: payload.payment_method,
          payment_status: "Menunggu Pembayaran",
          order_status: "Menunggu Konfirmasi",
        })
        .select()
        .single();

      if (!error && data) {
        createdOrder = data as Order;
        break;
      }

      lastInsertError = error?.message || "Gagal membuat pesanan.";
      nextSequence += 1;
    }

    if (!createdOrder) {
      return { error: `Pesanan gagal disimpan: ${lastInsertError}` };
    }

    const { error: itemsError } = await supabase.from("order_items").insert(
      lines.map(({ product, quantity }) => ({
        order_id: createdOrder.id,
        product_id: product.id,
        quantity,
        subtotal: Number(product.price) * quantity,
      }))
    );

    if (itemsError) {
      await supabase.from("orders").delete().eq("id", createdOrder.id);
      return { error: `Item pesanan gagal disimpan: ${itemsError.message}` };
    }

    const shouldDeductStandStock =
      payload.order_method === "Stand" ||
      (payload.order_method === "Delivery" && allInStandStock);

    if (shouldDeductStandStock) {
      for (const { product, quantity } of lines) {
        const nextStock = Math.max(0, product.stock_stand - quantity);
        const { error: stockError } = await supabase
          .from("products")
          .update({ stock_stand: nextStock })
          .eq("id", product.id);
        if (stockError) {
          setNotice(
            `Pesanan dibuat, tetapi stok ${product.name} gagal diperbarui: ${stockError.message}`
          );
        }
      }
    }

    await refresh();
    return {
      orderCode: createdOrder.order_code,
      subtotal: itemsSubtotal,
      shippingFee,
      totalAmount,
    };
  };

  const handleLookupOrders = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    const upper = trimmed.toUpperCase();
    const isCode = upper.startsWith("SWT-") || upper.startsWith("DST-");

    const { data, error } = isCode
      ? await supabase
          .from("orders")
          .select("*")
          .ilike("order_code", trimmed)
          .order("created_at", { ascending: false })
      : await supabase
          .from("orders")
          .select("*")
          .eq("customer_phone", trimmed)
          .order("created_at", { ascending: false });

    if (error) {
      return {
        orders: [] as Order[],
        itemsByOrder: {},
        message: `Gagal mencari pesanan: ${error.message}`,
      };
    }

    const matchedOrders = (data || []) as Order[];
    if (!matchedOrders.length) {
      return {
        orders: [] as Order[],
        itemsByOrder: {},
        message:
          "Pesanan tidak ditemukan. Periksa kembali kode pesanan atau nomor WhatsApp Anda.",
      };
    }

    const { data: matchedItems } = await supabase
      .from("order_items")
      .select("*")
      .in(
        "order_id",
        matchedOrders.map((o) => o.id)
      );

    const productNames = new Map(products.map((p) => [p.id, p.name]));
    const itemsByOrder: Record<
      string,
      Array<{ productName: string; quantity: number; subtotal: number }>
    > = {};

    ((matchedItems || []) as OrderItem[]).forEach((item) => {
      const list = itemsByOrder[item.order_id] || [];
      list.push({
        productName: productNames.get(item.product_id) || "Menu Sweetly",
        quantity: item.quantity,
        subtotal: Number(item.subtotal),
      });
      itemsByOrder[item.order_id] = list;
    });

    return { orders: matchedOrders, itemsByOrder };
  };

  const handleSendChatMessage = async (payload: {
    customer_name: string;
    customer_contact: string;
    order_code: string;
    message: string;
  }) => {
    const hasSentCustomerMessageBefore = chatMessages.some(
      (m) => m.session_id === chatSessionId && m.sender === "customer"
    );

    await appendChatMessage({
      session_id: chatSessionId,
      customer_name: payload.customer_name,
      customer_contact: payload.customer_contact,
      order_code: payload.order_code,
      sender: "customer",
      message: payload.message,
    });

    if (!hasSentCustomerMessageBefore) {
      await appendChatMessage({
        session_id: chatSessionId,
        customer_name: payload.customer_name,
        customer_contact: payload.customer_contact,
        order_code: payload.order_code,
        sender: "bot",
        message: FIRST_MESSAGE_AUTOREPLY,
      });
    }

    await refreshChats();
  };

  const handleSelectChatFaq = async (
    faq: FaqPreset,
    profile: {
      customer_name: string;
      customer_contact: string;
      order_code: string;
    }
  ) => {
    await appendChatMessage({
      session_id: chatSessionId,
      customer_name: profile.customer_name || "Pengunjung",
      customer_contact: profile.customer_contact || "-",
      order_code: profile.order_code,
      sender: "customer",
      message: faq.question,
    });

    await appendChatMessage({
      session_id: chatSessionId,
      customer_name: profile.customer_name || "Pengunjung",
      customer_contact: profile.customer_contact || "-",
      order_code: profile.order_code,
      sender: "bot",
      message: faq.answer,
    });

    await refreshChats();
  };

  const handleSendAdminChatReply = async (payload: {
    session_id: string;
    customer_name: string;
    customer_contact: string;
    order_code: string;
    message: string;
  }) => {
    await appendChatMessage({
      session_id: payload.session_id,
      customer_name: payload.customer_name,
      customer_contact: payload.customer_contact,
      order_code: payload.order_code,
      sender: "admin",
      message: payload.message,
    });
    await refreshChats();
  };

  const handleSaveProduct = async (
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
  ) => {
    const result = editingId
      ? await supabase.from("products").update(payload).eq("id", editingId)
      : await supabase.from("products").insert(payload);

    if (result.error) {
      setNotice(`Produk gagal disimpan: ${result.error.message}`);
      return false;
    }

    setNotice(
      editingId ? "Produk berhasil diperbarui." : "Produk baru ditambahkan."
    );
    await refresh();
    return true;
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`Hapus produk "${product.name}"?`)) return;
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id);
    if (error) {
      setNotice(
        error.message.toLowerCase().includes("foreign key")
          ? `Produk "${product.name}" tidak dapat dihapus karena sudah ada di riwayat pesanan. Tutup PO atau ubah stok menjadi 0 sebagai gantinya.`
          : `Produk gagal dihapus: ${error.message}`
      );
      return;
    }
    setNotice(`Produk "${product.name}" dihapus.`);
    await refresh();
  };

  const handleToggleProduct = async (
    product: Product,
    field: "is_po_open" | "is_signature"
  ) => {
    const { error } = await supabase
      .from("products")
      .update({ [field]: !product[field] })
      .eq("id", product.id);
    if (error) {
      setNotice(`Gagal mengubah status produk: ${error.message}`);
      return;
    }
    await refresh();
  };

  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock_stand + delta);
    const { error } = await supabase
      .from("products")
      .update({ stock_stand: nextStock })
      .eq("id", product.id);
    if (error) {
      setNotice(`Gagal memperbarui stok: ${error.message}`);
      return;
    }
    await refresh();
  };

  const handleUpdateOrder = async (
    orderId: string,
    column: "order_status" | "payment_status",
    value: string
  ) => {
    const { error } = await supabase
      .from("orders")
      .update({ [column]: value })
      .eq("id", orderId);
    if (error) {
      setNotice(`Gagal memperbarui pesanan: ${error.message}`);
      return;
    }
    await refresh();
  };

  const handleSaveSupplier = async (
    payload: {
      supplier_name: string;
      ingredient_name: string;
      contact_phone: string;
      stock_status: StockStatus;
      last_order_date: string | null;
    },
    editingId?: string
  ) => {
    const result = editingId
      ? await supabase.from("suppliers").update(payload).eq("id", editingId)
      : await supabase.from("suppliers").insert(payload);

    if (result.error) {
      setNotice(`Pemasok gagal disimpan: ${result.error.message}`);
      return false;
    }

    setNotice(
      editingId ? "Data pemasok diperbarui." : "Pemasok baru ditambahkan."
    );
    await refresh();
    return true;
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    if (!window.confirm(`Hapus pemasok "${supplier.supplier_name}"?`)) return;
    const { error } = await supabase
      .from("suppliers")
      .delete()
      .eq("id", supplier.id);
    if (error) {
      setNotice(`Gagal menghapus pemasok: ${error.message}`);
      return;
    }
    setNotice(`Pemasok "${supplier.supplier_name}" dihapus.`);
    await refresh();
  };

  const handleLogout = () => {
    writeStoredAdminSession(false);
    setAdminAuthenticated(false);
    setView("shop");
    if (mode === "admin") {
      router.push("/");
    }
  };

  const handleAdminLoginSuccess = () => {
    writeStoredAdminSession(true);
    setLoginOpen(false);
    setAdminAuthenticated(true);
    setView("admin");
  };

  const showAdminDashboard =
    mode === "admin" ? adminAuthenticated : view === "admin" && adminAuthenticated;

  if (!authChecked) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#FFFDF9] p-6 text-[#32271f]">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid h-12 w-12 animate-pulse place-items-center rounded-full bg-[#6F4E37] text-white">
            <CakeSlice size={22} />
          </span>
          <p className="font-serif text-lg text-[#4b382c]">Sweetly</p>
          <span className="text-xs text-[#8c786a]">
            Memuat sesi halaman...
          </span>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FFFDF9] text-[#32271f]">
      {notice && (
        <div className="fixed right-4 top-20 z-[80] flex max-w-md items-start gap-3 rounded-2xl border border-[#F3E8E2] bg-white px-4 py-3 text-xs shadow-lg">
          <CircleHelp size={18} className="mt-0.5 shrink-0 text-[#6F4E37]" />
          <span className="leading-5 text-[#4b382c]">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Tutup notifikasi"
            className="text-[#8c786a] hover:text-[#4b382c]"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {mode === "admin" && !adminAuthenticated ? (
        <AdminLoginScreen
          onSuccess={handleAdminLoginSuccess}
          onBackToShop={() => router.push("/")}
        />
      ) : showAdminDashboard ? (
        <AdminDashboard
          products={products}
          orders={orders}
          orderItems={orderItems}
          suppliers={suppliers}
          chatMessages={chatMessages}
          chatSource={chatSource}
          onLogout={handleLogout}
          onRefreshData={refresh}
          onRefreshChats={refreshChats}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onToggleProduct={handleToggleProduct}
          onAdjustStock={handleAdjustStock}
          onUpdateOrder={handleUpdateOrder}
          onSaveSupplier={handleSaveSupplier}
          onDeleteSupplier={handleDeleteSupplier}
          onSendAdminChatReply={handleSendAdminChatReply}
        />
      ) : (
        <CustomerShop
          products={products}
          loading={loading}
          cart={cart}
          chatMessages={chatMessages}
          chatSessionId={chatSessionId}
          onChangeCart={handleChangeCart}
          onClearCart={handleClearCart}
          onOpenAdminLogin={() => setLoginOpen(true)}
          onSubmitOrder={handleSubmitOrder}
          onLookupOrders={handleLookupOrders}
          onSendChatMessage={handleSendChatMessage}
          onSelectChatFaq={handleSelectChatFaq}
        />
      )}

      {loginOpen && (
        <AdminLoginModal
          onClose={() => setLoginOpen(false)}
          onSuccess={handleAdminLoginSuccess}
        />
      )}
    </main>
  );
}
