"use client";

import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { Modal } from "@/components/Modal";

interface AdminLoginModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminLoginModal({ onClose, onSuccess }: AdminLoginModalProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim() === "admin" && password === "admin123") {
      setError("");
      onSuccess();
    } else {
      setError("Username atau password salah. Gunakan kredensial demo di bawah.");
    }
  };

  return (
    <Modal
      title="Login Admin Studio"
      subtitle="Masuk untuk mengelola produk, stok, pesanan, dan pemasok."
      onClose={onClose}
    >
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

        <p className="rounded-xl border border-[#F3E8E2] bg-[#faf3ee] px-4 py-3 text-center text-[11px] text-[#8f7768]">
          Petunjuk kredensial demo: Username <strong>admin</strong> · Password{" "}
          <strong>admin123</strong>
        </p>
      </form>
    </Modal>
  );
}
