"use client";

import { useState, type FormEvent } from "react";
import { CakeSlice, Lock } from "lucide-react";
import { Modal } from "@/components/Modal";

interface AdminLoginFormProps {
  onSuccess: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}

export function AdminLoginForm({
  onSuccess,
  onCancel,
  cancelLabel,
}: AdminLoginFormProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim() === "admin" && password === "admin123") {
      setError("");
      onSuccess();
    } else {
      setError("Username atau password salah. Silakan periksa kembali.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block text-xs font-semibold text-[#68574a]">
        Username
        <input
          autoFocus
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="field mt-2 w-full rounded-xl px-4 py-3 text-sm"
          placeholder="Masukkan username"
        />
      </label>

      <label className="block text-xs font-semibold text-[#68574a]">
        Password
        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field mt-2 w-full rounded-xl px-4 py-3 text-sm"
          placeholder="Masukkan password"
        />
      </label>

      {error && (
        <p className="rounded-xl bg-[#FFE4E6] px-3.5 py-2.5 text-xs font-medium text-[#E11D48]">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#563b29]"
      >
        <Lock size={15} />
        Masuk ke Dashboard Admin
      </button>

      {onCancel && cancelLabel && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full rounded-xl border border-[#F3E8E2] bg-white py-2.5 text-xs font-semibold text-[#6F4E37] transition hover:bg-[#faf3ee]"
        >
          {cancelLabel}
        </button>
      )}
    </form>
  );
}

interface AdminLoginModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminLoginModal({ onClose, onSuccess }: AdminLoginModalProps) {
  return (
    <Modal
      title="Login Admin Sweetly"
      subtitle="Masuk untuk mengelola menu, jadwal PO, pesanan, chat pelanggan, dan pemasok Sweetly."
      onClose={onClose}
    >
      <AdminLoginForm onSuccess={onSuccess} />
    </Modal>
  );
}

interface AdminLoginPageProps {
  onSuccess: () => void;
  onBackToShop: () => void;
}

export function AdminLoginScreen({
  onSuccess,
  onBackToShop,
}: AdminLoginPageProps) {
  return (
    <div className="grid min-h-screen place-items-center bg-[#FFFDF9] p-4">
      <div className="w-full max-w-[440px] rounded-[26px] border border-[#F3E8E2] bg-white p-7 shadow-xl shadow-[#6F4E37]/5 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#6F4E37] text-white">
            <CakeSlice size={20} />
          </span>
          <div>
            <strong className="block font-serif text-xl leading-5 text-[#32271f]">
              Sweetly
            </strong>
            <small className="text-[9px] font-semibold tracking-[.2em] text-[#8B5A2B]">
              PORTAL ADMIN
            </small>
          </div>
        </div>

        <h1 className="font-serif text-2xl text-[#4b382c]">
          Masuk ke Dashboard Admin
        </h1>
        <p className="mt-1.5 mb-5 text-xs leading-5 text-[#8c786a]">
          Silakan masukkan kredensial admin untuk mengelola menu, pesanan,
          jadwal PO, dan pemasok Sweetly.
        </p>

        <AdminLoginForm
          onSuccess={onSuccess}
          onCancel={onBackToShop}
          cancelLabel="Kembali ke Halaman Toko"
        />
      </div>
    </div>
  );
}
