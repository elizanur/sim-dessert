"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { AdminLoginModal } from "@/components/AdminLoginModal";
import { CustomerShop, type CheckoutPayload } from "@/components/CustomerShop";
import { supabase } from "@/lib/supabase";
import type {
  CartMap,
  Order,
  OrderItem,
  Product,
  StockStatus,
  Supplier,
} from "@/lib/types";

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

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const [view, setView] = useState<"shop" | "admin">("shop");
  const [loginOpen, setLoginOpen] = useState(false);
  const [cart, setCart] = useState<CartMap>({});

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

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      const result = await fetchStudioData();
      if (!active) return;
      if (result.error) {
        setNotice(`Tidak dapat memuat data: ${result.error.message}`);
      } else {
        setProducts(result.products);
        setOrders(result.orders);
        setOrderItems(result.orderItems);
        setSuppliers(result.suppliers);
      }
      setLoading(false);
    };

    void loadInitial();

    const channel = supabase
      .channel("dessert-studio-realtime")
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
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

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
  ): Promise<{ orderCode?: string; error?: string }> => {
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
      if (payload.order_type === "PO" && !product.is_po_open) {
        return { error: `Menu "${product.name}" sedang tutup PO.` };
      }
      if (payload.order_type === "Stand" && quantity > product.stock_stand) {
        return {
          error: `Stok stand "${product.name}" hanya tersisa ${product.stock_stand} pcs.`,
        };
      }
      lines.push({ product, quantity });
    }

    const totalAmount = lines.reduce(
      (sum, line) => sum + Number(line.product.price) * line.quantity,
      0
    );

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
          ? `DST-${year}${String(nextSequence).padStart(3, "0")}`
          : `DST-${year}${String(Date.now()).slice(-4)}${attempt}`;

      const { data, error } = await supabase
        .from("orders")
        .insert({
          order_code: candidateCode,
          customer_name: payload.customer_name,
          customer_phone: payload.customer_phone,
          order_type: payload.order_type,
          pickup_date: payload.pickup_date,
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

    if (payload.order_type === "Stand") {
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
    return { orderCode: createdOrder.order_code };
  };

  const handleLookupOrders = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    const isCode = trimmed.toUpperCase().startsWith("DST-");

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
        productName: productNames.get(item.product_id) || "Menu Dessert",
        quantity: item.quantity,
        subtotal: Number(item.subtotal),
      });
      itemsByOrder[item.order_id] = list;
    });

    return { orders: matchedOrders, itemsByOrder };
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

      {view === "shop" ? (
        <CustomerShop
          products={products}
          loading={loading}
          cart={cart}
          onChangeCart={handleChangeCart}
          onClearCart={handleClearCart}
          onOpenAdminLogin={() => setLoginOpen(true)}
          onSubmitOrder={handleSubmitOrder}
          onLookupOrders={handleLookupOrders}
        />
      ) : (
        <AdminDashboard
          products={products}
          orders={orders}
          orderItems={orderItems}
          suppliers={suppliers}
          onLogout={() => setView("shop")}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onToggleProduct={handleToggleProduct}
          onAdjustStock={handleAdjustStock}
          onUpdateOrder={handleUpdateOrder}
          onSaveSupplier={handleSaveSupplier}
          onDeleteSupplier={handleDeleteSupplier}
        />
      )}

      {loginOpen && (
        <AdminLoginModal
          onClose={() => setLoginOpen(false)}
          onSuccess={() => {
            setLoginOpen(false);
            setView("admin");
          }}
        />
      )}
    </main>
  );
}
