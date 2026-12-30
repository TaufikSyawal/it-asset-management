"use client";

import React, { useEffect } from "react";
import { X, AlertCircle } from "lucide-react";

interface ConfirmActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: React.ReactNode;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "success" | "primary";
  icon: React.ReactNode;
  loading?: boolean;
  error?: string | null;
  children?: React.ReactNode;
}

const TONE_STYLES = {
  danger: {
    iconWrap: "bg-[#FFEDEB] text-[#E51227]",
    button: "bg-[#E51227] hover:bg-[#C40F21] text-white focus-visible:ring-[#E51227]",
  },
  success: {
    iconWrap: "bg-[#EBF9F4] text-[#097350]",
    button: "bg-[#097350] hover:bg-[#075c40] text-white focus-visible:ring-[#097350]",
  },
  primary: {
    iconWrap: "bg-[#F5E9EC] text-[#5B0017]",
    button: "bg-[#5B0017] hover:bg-[#881237] text-white focus-visible:ring-[#5B0017]",
  },
} as const;

export default function ConfirmActionModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  icon,
  loading = false,
  error = null,
  children,
}: ConfirmActionModalProps) {
  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const styles = TONE_STYLES[tone];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#171717]/40"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[440px] bg-white border border-[#E5E5E5] rounded-lg shadow-xl overflow-hidden">
        {/* Header & Warning Icon */}
        <div className="px-6 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${styles.iconWrap}`}
            >
              {icon}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close modal"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h2 className="mt-4 text-base font-semibold text-[#171717]">{title}</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#525252]">{description}</p>
        </div>

        {/* Summary Box */}
        {children && (
          <div className="mx-6 my-4 bg-[#F5F5F5] border border-[#E5E5E5] rounded-md p-3 flex flex-col gap-2">
            {children}
          </div>
        )}

        {/* Inline Error */}
        {error && (
          <div className="mx-6 mb-4 p-2.5 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-[#930012] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#E51227]" />
            <span>{error}</span>
          </div>
        )}

        {/* Sticky Footer */}
        <footer
          className={`px-6 py-4 border-t border-[#F0F0F0] bg-white flex items-center justify-end gap-2 ${
            !children && !error ? "mt-5" : ""
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="inline-flex items-center justify-center h-9 px-4 rounded-md bg-white text-[#171717] border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[13px] font-medium transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`inline-flex items-center justify-center h-9 px-4 rounded-md text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 ${styles.button}`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}
