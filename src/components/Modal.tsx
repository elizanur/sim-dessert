"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = "max-w-[480px]",
}: ModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-[#281d17]/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`my-auto w-full ${maxWidthClass} rounded-[25px] border border-[#F3E8E2] bg-[#FFFDF9] p-6 shadow-2xl sm:p-7`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-[25px] leading-tight text-[#4b382c]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1.5 text-xs leading-5 text-[#8c786a]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#f7eee8] text-[#725948] transition hover:bg-[#efe0d6]"
          >
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
