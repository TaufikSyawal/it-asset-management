"use client";

import React, { useState, useEffect } from "react";
import { CompanyDTO, AssetCategory, AssetDTO } from "@/shared/types";
import { sortByEntityOrder } from "@/shared/format";
import { createStockOpnameSession } from "@/frontend/services/stockOpnameService";
import { getAssets } from "@/frontend/services/assetService";
import { X, QrCode, AlertCircle } from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface NewStockOpnameModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: CompanyDTO[];
  assets: AssetDTO[];
  currentUserName: string;
  defaultCompanyId?: string;
  onSuccess: () => void;
}

const CATEGORIES: Array<{ value: AssetCategory; label: string }> = [
  { value: "LAPTOP", label: "Laptops" },
  { value: "DESKTOP", label: "Desktops" },
  { value: "SERVER", label: "Servers" },
  { value: "MONITOR", label: "Monitors" },
  { value: "PRINTER", label: "Printers" },
  { value: "NETWORK_EQUIPMENT", label: "Networking" },
  { value: "ACCESSORY", label: "Accessories" },
  { value: "OTHER", label: "Other" },
];

export default function NewStockOpnameModal({
  isOpen,
  onClose,
  companies,
  assets,
  currentUserName,
  defaultCompanyId,
  onSuccess,
}: NewStockOpnameModalProps) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [companyId, setCompanyId] = useState("ALL");
  const [locationScope, setLocationScope] = useState("ALL");
  const [categoryScope, setCategoryScope] = useState("ALL");
  const [conductedBy, setConductedBy] = useState(currentUserName);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [unscopedAssets, setUnscopedAssets] = useState<AssetDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle("");
    setCompanyId(defaultCompanyId && defaultCompanyId !== "ALL" ? defaultCompanyId : "ALL");
    setLocationScope("ALL");
    setCategoryScope("ALL");
    setConductedBy(currentUserName);
    setNotes("");
    setError(null);

    let cancelled = false;
    setLoadingPreview(true);
    getAssets({ limit: 5000 })
      .then((res) => {
        if (!cancelled && Array.isArray(res.assets)) {
          setUnscopedAssets(res.assets);
        }
      })
      .catch(() => {
        // Fall back to passed assets prop
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, currentUserName, defaultCompanyId]);

  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const orderedCompanies = sortByEntityOrder(companies);
  const previewSource = unscopedAssets ?? assets;

  const availableLocations = Array.from(
    new Set(previewSource.map((a) => a.location).filter(Boolean))
  ).sort();

  const matchingAssets = previewSource.filter((a) => {
    if (a.isArchived || a.status === "DISPOSED") return false;
    if (companyId !== "ALL" && a.companyId !== companyId) return false;
    if (locationScope !== "ALL" && a.location !== locationScope) return false;
    if (categoryScope !== "ALL" && a.category !== categoryScope) return false;
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please provide an audit session title.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await createStockOpnameSession({
        title: title.trim(),
        companyId,
        locationScope,
        categoryScope,
        conductedBy: conductedBy.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (res.error) {
        throw new Error(res.error);
      }

      toast.success(
        "Audit session started",
        `${title.trim()} (${matchingAssets.length} assets)`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.message || "Failed to initialize stock opname session.";
      setError(msg);
      toast.error("Failed to start session", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-opname-modal-title"
    >
      <div className="bg-white rounded-lg shadow-xl border border-[#E5E5E5] w-full max-w-[560px] overflow-hidden my-6 flex flex-col">
        {/* 1. Header */}
        <header className="px-6 py-4 border-b border-[#E5E5E5] bg-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0 mt-0.5">
              <QrCode className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2
                id="new-opname-modal-title"
                className="text-base font-semibold text-[#171717] truncate"
              >
                New stock opname session
              </h2>
              <p className="text-[13px] text-[#525252] mt-0.5">
                Define the audit scope to capture a permanent expected asset snapshot.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* 2. Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col">
          <div className="p-6 flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
            {error && (
              <div
                role="alert"
                className="p-2.5 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-xs text-[#930012] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Audit Session Title */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="audit-session-title"
                className="text-xs font-medium text-[#171717]"
              >
                Audit session title <span className="text-[#E51227]">*</span>
              </label>
              <input
                id="audit-session-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Q2 2026 HQ Hardware Audit"
                className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            {/* 3-Field Scope Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#171717]">
                  Entity scope
                </label>
                <Select
                  value={companyId}
                  onValueChange={setCompanyId}
                  aria-label="Entity scope"
                  className="w-full"
                  options={[
                    {
                      value: "ALL",
                      label: `All entities (${
                        orderedCompanies.length > 0
                          ? orderedCompanies.map((c) => c.code).join(", ")
                          : "RCI, GMD, GMC, TEL"
                      })`,
                    },
                    ...orderedCompanies.map((c) => ({
                      value: c.id,
                      label: `${c.code} - ${c.name}`,
                    })),
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#171717]">
                  Location scope
                </label>
                <Select
                  value={locationScope}
                  onValueChange={setLocationScope}
                  aria-label="Location scope"
                  className="w-full"
                  options={[
                    { value: "ALL", label: "All locations" },
                    ...availableLocations.map((loc) => ({ value: loc, label: loc })),
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#171717]">
                  Category scope
                </label>
                <Select
                  value={categoryScope}
                  onValueChange={setCategoryScope}
                  aria-label="Category scope"
                  className="w-full"
                  options={[
                    { value: "ALL", label: "All categories" },
                    ...CATEGORIES.map((cat) => ({ value: cat.value, label: cat.label })),
                  ]}
                />
              </div>
            </div>

            {/* Lead Auditor */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="audit-conducted-by"
                className="text-xs font-medium text-[#171717]"
              >
                Auditor / lead inspector
              </label>
              <input
                id="audit-conducted-by"
                type="text"
                value={conductedBy}
                onChange={(e) => setConductedBy(e.target.value)}
                placeholder="Full name of auditor"
                className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            {/* Audit Notes */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="audit-session-notes"
                className="text-xs font-medium text-[#171717]"
              >
                Audit notes <span className="text-[#737373] font-normal">(optional)</span>
              </label>
              <textarea
                id="audit-session-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional instructions or focus areas for field auditors..."
                className="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] resize-none focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            {/* Expected Snapshot Preview Box */}
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md px-4 py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#171717]">Snapshot scope preview</p>
                <p className="text-xs text-[#525252] mt-0.5">
                  Active non-archived assets matching selected filters
                </p>
              </div>
              <span className="font-mono font-num tabular-nums text-sm font-semibold text-[#5B0017] whitespace-nowrap shrink-0">
                {loadingPreview
                  ? "Calculating..."
                  : `${matchingAssets.length} ${matchingAssets.length === 1 ? "asset" : "assets"}`}
              </span>
            </div>
          </div>

          {/* 3. Footer */}
          <footer className="px-6 py-4 border-t border-[#F0F0F0] bg-white flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 border border-[#E5E5E5] text-[#171717] bg-white hover:bg-[#F5F5F5] text-[13px] font-medium rounded-md transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || loadingPreview || matchingAssets.length === 0}
              className="h-9 px-4 bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <QrCode className="w-4 h-4" />
              <span>
                {loading ? "Starting..." : "Start audit session"}
              </span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
