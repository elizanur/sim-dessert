"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CakeSlice,
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Send,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { CHAT_FAQ_PRESETS, type FaqPreset } from "@/lib/chatStorage";
import { formatTimeLabel, type ChatMessage } from "@/lib/types";

interface ChatWidgetProps {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  sessionId: string;
  messages: ChatMessage[];
  onSendCustomerMessage: (payload: {
    customer_name: string;
    customer_contact: string;
    order_code: string;
    message: string;
  }) => Promise<void>;
  onSelectFaq: (
    faq: FaqPreset,
    profile: {
      customer_name: string;
      customer_contact: string;
      order_code: string;
    }
  ) => Promise<void>;
}

export function ChatWidget({
  open,
  onOpenChange,
  sessionId,
  messages,
  onSendCustomerMessage,
  onSelectFaq,
}: ChatWidgetProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [draft, setDraft] = useState("");
  const [formError, setFormError] = useState("");
  const [sending, setSending] = useState(false);
  const [profileExpanded, setProfileExpanded] = useState(false);
  const [faqExpanded, setFaqExpanded] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const sessionMessages = messages.filter((m) => m.session_id === sessionId);
  const lastCustomerMsg = [...sessionMessages]
    .reverse()
    .find((m) => m.sender === "customer");

  const resolvedName = customerName || lastCustomerMsg?.customer_name || "";
  const resolvedContact =
    customerContact || lastCustomerMsg?.customer_contact || "";
  const resolvedOrderCode = orderCode || lastCustomerMsg?.order_code || "";
  const hasCompleteProfile = Boolean(
    resolvedName.trim() &&
      resolvedContact.trim() &&
      resolvedContact.trim() !== "-"
  );

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, sessionMessages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (
      !resolvedName.trim() ||
      !resolvedContact.trim() ||
      resolvedContact.trim() === "-"
    ) {
      setProfileExpanded(true);
      setFormError(
        "Isi nama dan nomor WhatsApp/kontak agar admin dapat membalas."
      );
      return;
    }
    if (!draft.trim()) return;

    setSending(true);
    await onSendCustomerMessage({
      customer_name: resolvedName.trim(),
      customer_contact: resolvedContact.trim(),
      order_code: resolvedOrderCode.trim(),
      message: draft.trim(),
    });
    setDraft("");
    setProfileExpanded(false);
    setSending(false);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-full bg-[#6F4E37] px-5 py-3.5 text-xs font-semibold text-white shadow-xl shadow-[#6F4E37]/25 transition hover:-translate-y-0.5 hover:bg-[#563b29]"
          aria-label="Buka Chat Admin Sweetly"
        >
          <MessageCircle size={17} />
          <span>Chat Admin</span>
        </button>
      )}

      {open && (
        <div
          className="fixed bottom-4 right-4 z-50 flex h-[82vh] max-h-[680px] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[26px] border border-[#F3E8E2] bg-[#FFFDF9] shadow-2xl sm:bottom-5 sm:right-5 sm:w-[460px] md:w-[480px]"
          role="dialog"
          aria-label="Chat Admin Sweetly"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 bg-[#6F4E37] px-4 py-3.5 text-white sm:px-5 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-[#FFE4E6]">
                <CakeSlice size={19} />
              </span>
              <div className="min-w-0">
                <strong className="block truncate font-serif text-[17px] leading-5">
                  Chat Admin Sweetly
                </strong>
                <span className="block truncate text-[10px] text-[#f4dfd3]">
                  Homemade Dessert · Siap membantu pesananmu
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              aria-label="Tutup chat"
            >
              <X size={16} />
            </button>
          </div>

          <div className="shrink-0 border-b border-[#F3E8E2] bg-[#faf3ed] px-4 py-2.5 sm:px-5">
            <button
              type="button"
              onClick={() => setFaqExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-[#8B5A2B]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles size={11} className="text-[#E11D48]" />
                Pertanyaan Cepat (FAQ)
              </span>
              <span className="inline-flex items-center gap-1 font-semibold normal-case tracking-normal text-[#6F4E37]">
                {faqExpanded ? "Ringkas" : "Tampilkan"}
                {faqExpanded ? (
                  <ChevronUp size={13} />
                ) : (
                  <ChevronDown size={13} />
                )}
              </span>
            </button>

            {faqExpanded && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CHAT_FAQ_PRESETS.map((faq) => (
                  <button
                    type="button"
                    key={faq.id}
                    onClick={() =>
                      void onSelectFaq(faq, {
                        customer_name: resolvedName,
                        customer_contact: resolvedContact,
                        order_code: resolvedOrderCode,
                      })
                    }
                    className="rounded-full border border-[#e7d4c8] bg-white px-2.5 py-1 text-[10px] font-medium text-[#6F4E37] transition hover:border-[#8B5A2B] hover:bg-[#fff8f4] sm:px-3 sm:text-[11px]"
                  >
                    {faq.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="flex items-start gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#EAD8CC] bg-[#FAF2EC] text-[#6F4E37]">
                <CakeSlice size={14} />
              </span>
              <div className="min-w-0 max-w-[85%] break-words rounded-2xl rounded-tl-sm border border-[#F3E8E2] bg-white px-3.5 py-2.5 text-xs leading-5 text-[#4b382c] shadow-[0_4px_14px_-10px_#6F4E37] sm:px-4 sm:py-3">
                <span className="mb-1 block text-[10px] font-bold text-[#8B5A2B]">
                  Asisten Sweetly
                </span>
                Halo! Selamat datang di <strong>Sweetly</strong>. Ada yang bisa
                kami bantu seputar stok Ready Stand, jadwal Pre-Order (PO), atau
                pengiriman Delivery?
              </div>
            </div>

            {sessionMessages.map((msg) => {
              const isCustomer = msg.sender === "customer";
              const isAdmin = msg.sender === "admin";
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isCustomer ? "justify-end" : "justify-start"}`}
                >
                  {!isCustomer && (
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                        isAdmin
                          ? "bg-[#6F4E37] text-[#FFE4E6]"
                          : "border border-[#EAD8CC] bg-[#FAF2EC] text-[#6F4E37]"
                      }`}
                    >
                      {isAdmin ? (
                        <Heart size={13} fill="currentColor" />
                      ) : (
                        <CakeSlice size={14} />
                      )}
                    </span>
                  )}

                  <div
                    className={`min-w-0 max-w-[85%] break-words rounded-2xl px-3.5 py-2.5 text-xs leading-5 sm:px-4 sm:py-3 ${
                      isCustomer
                        ? "rounded-tr-sm bg-[#6F4E37] text-white"
                        : "rounded-tl-sm border border-[#F3E8E2] bg-white text-[#4b382c] shadow-[0_4px_14px_-10px_#6F4E37]"
                    }`}
                  >
                    {!isCustomer && (
                      <span className="mb-1 block text-[10px] font-bold text-[#8B5A2B]">
                        {isAdmin ? "Admin Sweetly" : "Asisten Sweetly"}
                      </span>
                    )}
                    <p className="whitespace-pre-line">{msg.message}</p>
                    <span
                      className={`mt-1.5 block text-[9px] ${
                        isCustomer ? "text-white/75" : "text-[#9a877a]"
                      }`}
                    >
                      {formatTimeLabel(msg.created_at)}
                    </span>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="shrink-0 space-y-2 border-t border-[#F3E8E2] bg-white px-4 py-3 sm:px-5 sm:py-3.5"
          >
            <div className="rounded-xl border border-[#F3E8E2] bg-[#fcf8f5] px-3 py-2">
              <button
                type="button"
                onClick={() => setProfileExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 text-left text-[11px]"
              >
                <span className="flex min-w-0 items-center gap-1.5 text-[#5c483a]">
                  <UserRound size={13} className="shrink-0 text-[#8B5A2B]" />
                  {hasCompleteProfile ? (
                    <span className="truncate">
                      <strong>{resolvedName}</strong> · {resolvedContact}
                      {resolvedOrderCode ? ` · ${resolvedOrderCode}` : ""}
                    </span>
                  ) : (
                    <span className="truncate font-medium text-[#8B5A2B]">
                      Nama &amp; Kontak WhatsApp / Kode Pesanan (opsional)
                    </span>
                  )}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#6F4E37]">
                  {profileExpanded ? "Tutup" : hasCompleteProfile ? "Ubah" : "Isi"}
                  {profileExpanded ? (
                    <ChevronUp size={13} />
                  ) : (
                    <ChevronDown size={13} />
                  )}
                </span>
              </button>

              {profileExpanded && (
                <div className="mt-2.5 space-y-2 border-t border-[#efe4dc] pt-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={resolvedName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nama Anda *"
                      className="field min-w-0 rounded-xl px-3 py-2 text-[11px]"
                    />
                    <input
                      value={resolvedContact === "-" ? "" : resolvedContact}
                      onChange={(e) => setCustomerContact(e.target.value)}
                      placeholder="No. WA / Kontak *"
                      className="field min-w-0 rounded-xl px-3 py-2 text-[11px]"
                    />
                  </div>
                  <input
                    value={resolvedOrderCode}
                    onChange={(e) => setOrderCode(e.target.value)}
                    placeholder="Kode pesanan (opsional, misal: SWT-2026001)"
                    className="field w-full min-w-0 rounded-xl px-3 py-1.5 text-[11px]"
                  />
                </div>
              )}
            </div>

            {formError && (
              <p className="text-[10px] font-medium text-[#E11D48]">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan untuk admin Sweetly..."
                className="field min-w-0 flex-1 rounded-full px-4 py-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#6F4E37] text-white transition hover:bg-[#563b29] disabled:opacity-50"
                aria-label="Kirim pesan"
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
