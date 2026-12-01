import { supabase } from "@/lib/supabase";
import type { ChatMessage, ChatSender } from "@/lib/types";

const LOCAL_STORAGE_KEY = "sweetly_customer_chats_v1";
const SESSION_STORAGE_KEY = "sweetly_chat_session_v1";
export const CHAT_UPDATED_EVENT = "sweetly-chat-updated";

export interface FaqPreset {
  id: string;
  label: string;
  question: string;
  answer: string;
}

export const CHAT_FAQ_PRESETS: FaqPreset[] = [
  {
    id: "order-delivery",
    label: "Cara Pesan & Ongkir Delivery",
    question: "Bagaimana cara pesan dan berapa ongkir Delivery Sweetly?",
    answer:
      "Pilih menu favoritmu lalu buka Keranjang → Checkout dan pilih metode Delivery (Diantar). Isi alamat lengkap & patokan. Ongkos kirim menyesuaikan jarak pengantaran dan akan kami konfirmasi melalui WhatsApp/Chat sebelum kurir berangkat.",
  },
  {
    id: "po-schedule",
    label: "Info Jadwal Pre-Order (PO)",
    question: "Bagaimana jadwal Pre-Order (PO) Sweetly?",
    answer:
      "Pre-Order (PO) Sweetly dibuka per batch produksi. Tanggal estimasi saat checkout bersifat tentatif menyesuaikan batch terbaru; jadwal siap pastinya akan kami kabari lewat WhatsApp atau Chat Admin. Kamu juga bisa cek catatan batch PO langsung di masing-masing kartu menu.",
  },
  {
    id: "track-order",
    label: "Cara Lacak Pesanan",
    question: "Bagaimana cara melacak status pesanan saya?",
    answer:
      "Gunakan bagian 'Lacak Pesanan' di halaman utama, lalu masukkan kode pesanan (contoh: SWT-2026001) atau nomor WhatsApp yang kamu pakai saat checkout untuk melihat progresnya secara real-time.",
  },
];

export const FIRST_MESSAGE_AUTOREPLY =
  "Terima kasih telah menghubungi Sweetly! Pesanmu sudah masuk ke tim kami. Admin Sweetly akan segera membalas pesan ini secepatnya — atau kamu bisa klik pertanyaan cepat di atas untuk info instan.";

const CANDIDATE_TABLES = ["customer_messages", "chat_messages", "messages"] as const;
let resolvedTable: string | null | "unavailable" = null;

function isMissingTableError(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("could not find the table") ||
    lower.includes("does not exist") ||
    lower.includes("schema cache")
  );
}

async function detectSupabaseChatTable(): Promise<string | null> {
  if (resolvedTable === "unavailable") return null;
  if (resolvedTable) return resolvedTable;

  for (const table of CANDIDATE_TABLES) {
    try {
      const { error } = await supabase.from(table).select("id").limit(1);
      if (!error) {
        resolvedTable = table;
        return table;
      }
      if (!isMissingTableError(error.message)) {
        resolvedTable = "unavailable";
        return null;
      }
    } catch {
      resolvedTable = "unavailable";
      return null;
    }
  }

  resolvedTable = "unavailable";
  return null;
}

function readLocalMessages(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalMessages(messages: ChatMessage[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(messages));
    window.dispatchEvent(new CustomEvent(CHAT_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getOrCreateChatSessionId(): string {
  if (typeof window === "undefined") return "session-default";
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const generated = `swt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `swt-${Date.now()}`;
  }
}

export async function loadChatMessages(): Promise<{
  messages: ChatMessage[];
  source: "supabase" | "local";
}> {
  const table = await detectSupabaseChatTable();
  if (table) {
    try {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        return {
          messages: data.map((row) => ({
            id: String(row.id),
            session_id: String(row.session_id || "default"),
            customer_name: String(row.customer_name || "Pelanggan"),
            customer_contact: String(row.customer_contact || ""),
            order_code: String(row.order_code || ""),
            sender: (row.sender as ChatSender) || "customer",
            message: String(row.message || ""),
            created_at: String(row.created_at || new Date().toISOString()),
          })),
          source: "supabase",
        };
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  return {
    messages: readLocalMessages(),
    source: "local",
  };
}

export async function appendChatMessage(input: {
  session_id: string;
  customer_name: string;
  customer_contact: string;
  order_code?: string;
  sender: ChatSender;
  message: string;
}): Promise<ChatMessage> {
  const newMsg: ChatMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    session_id: input.session_id,
    customer_name: input.customer_name.trim() || "Pelanggan",
    customer_contact: input.customer_contact.trim(),
    order_code: (input.order_code || "").trim(),
    sender: input.sender,
    message: input.message.trim(),
    created_at: new Date().toISOString(),
  };

  const table = await detectSupabaseChatTable();
  if (table) {
    try {
      const { data, error } = await supabase
        .from(table)
        .insert({
          session_id: newMsg.session_id,
          customer_name: newMsg.customer_name,
          customer_contact: newMsg.customer_contact,
          order_code: newMsg.order_code,
          sender: newMsg.sender,
          message: newMsg.message,
        })
        .select()
        .single();

      if (!error && data) {
        return {
          ...newMsg,
          id: String(data.id),
          created_at: String(data.created_at || newMsg.created_at),
        };
      }
    } catch {
      // Fallback gracefully to localStorage
    }
  }

  const current = readLocalMessages();
  const next = [...current, newMsg];
  writeLocalMessages(next);
  return newMsg;
}

export function getActiveSupabaseChatTable(): string | null {
  return resolvedTable && resolvedTable !== "unavailable" ? resolvedTable : null;
}
