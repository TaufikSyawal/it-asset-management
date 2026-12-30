"use client";

import React, { useState, useEffect } from "react";
import { StockOpnameSessionDTO } from "@/shared/types";
import { reconcileStockOpnameSession } from "@/frontend/services/stockOpnameService";
import { X, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface ReconcileModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: StockOpnameSessionDTO;
  onSuccess: () => void;
}

export default function ReconcileModal({
  isOpen,
  onClose,
  session,
  onSuccess,
}: ReconcileModalProps) {
  const toast = useToast();
  const [applyLocationUpdates, setApplyLocationUpdates] = useState(true);
  const [applyConditionUpdates, setApplyConditionUpdates] = useState(true);
  const [markUnscannedAsMissing, setMarkUnscannedAsMissing] = useState(false);
  const [reconciliationNotes, setReconciliationNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setApplyLocationUpdates(true);
      setApplyConditionUpdates(true);
      setMarkUnscannedAsMissing(false);
      setReconciliationNotes("");
      setError(null);
    }
  }, [isOpen, session.id]);

  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const stats = session.stats || {
    totalExpected: 0,
    scannedCount: 0,
    verifiedCount: 0,
    locationMismatchCount: 0,
    userMismatchCount: 0,
    missingCount: 0,
    unexpectedCount: 0,
    duplicateScansCount: 0,
    progressPercentage: 0,
  };

  const unscannedCount = Math.max(0, stats.totalExpected - stats.scannedCount);

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await reconcileStockOpnameSession(
        session.id,
        reconciliationNotes.trim() || undefined,
        {
          applyLocationUpdates,
          applyConditionUpdates,
          markUnscannedAsMissing,
        }
      );

      if (res.error) {
        throw new Error(res.error);
      }

      toast.success(
        "Inventory reconciled",
        `Session ${session.sessionNumber} completed and signed off.`
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.message || "Failed to reconcile stock opname session.";
      setError(msg);
      toast.error("Reconciliation failed", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reconcile-modal-title"
    >
      <div className="bg-white rounded-lg shadow-xl border border-[#E5E5E5] w-full max-w-[540px] overflow-hidden my-6 flex flex-col">
        {/* Header */}
        <header className="px-6 py-4 border-b border-[#E5E5E5] bg-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-[#EBF9F4] text-[#097350] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2
                id="reconcile-modal-title"
                className="text-base font-semibold text-[#171717] truncate"
              >
                Reconcile stock opname inventory
              </h2>
              <p className="text-xs font-mono tabular-nums text-[#525252] truncate mt-0.5">
                {session.sessionNumber} · {session.title}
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

        {/* Body */}
        <form onSubmit={handleReconcile} className="flex flex-col">
          <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
            {error && (
              <div
                role="alert"
                className="p-2.5 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-xs text-[#930012] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Variance Breakdown Card */}
            <div className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-md p-4 space-y-2.5">
              <span className="font-semibold text-[#171717] text-xs block">
                Audit discrepancy findings
              </span>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-[#525252]">
                <div className="flex justify-between items-center py-1 border-b border-[#E5E5E5]/70">
                  <span>Total expected</span>
                  <strong className="font-mono tabular-nums text-[#171717]">
                    {stats.totalExpected}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-[#E5E5E5]/70">
                  <span>Verified match</span>
                  <strong className="font-mono tabular-nums text-[#097350]">
                    {stats.verifiedCount}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-[#E5E5E5]/70">
                  <span>Location mismatches</span>
                  <strong className="font-mono tabular-nums text-[#B45309]">
                    {stats.locationMismatchCount}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-[#E5E5E5]/70">
                  <span>Assignee mismatches</span>
                  <strong className="font-mono tabular-nums text-[#B45309]">
                    {stats.userMismatchCount}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span>Unscanned / missing</span>
                  <strong className="font-mono tabular-nums text-[#E51227]">
                    {unscannedCount}
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span>Unexpected hardware</span>
                  <strong className="font-mono tabular-nums text-[#3C61BE]">
                    {stats.unexpectedCount}
                  </strong>
                </div>
              </div>
            </div>

            {/* Reconciliation Options */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#171717] block">
                Inventory update actions
              </span>

              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#E5E5E5] hover:bg-[#F5F5F5]/60 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={applyLocationUpdates}
                  onChange={(e) => setApplyLocationUpdates(e.target.checked)}
                  className="mt-0.5 rounded border-[#D4D4D4] text-[#5B0017] focus:ring-[#5B0017]"
                />
                <div>
                  <span className="text-xs font-semibold text-[#171717] block">
                    Update asset physical location
                  </span>
                  <p className="text-xs text-[#525252] mt-0.5">
                    Syncs verified room locations into permanent asset records for location mismatches.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#E5E5E5] hover:bg-[#F5F5F5]/60 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={applyConditionUpdates}
                  onChange={(e) => setApplyConditionUpdates(e.target.checked)}
                  className="mt-0.5 rounded border-[#D4D4D4] text-[#5B0017] focus:ring-[#5B0017]"
                />
                <div>
                  <span className="text-xs font-semibold text-[#171717] block">
                    Update physical condition ratings
                  </span>
                  <p className="text-xs text-[#525252] mt-0.5">
                    Records hardware wear or damage observed during the physical audit.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[#E51227]/30 bg-[#FFEDEB]/40 hover:bg-[#FFEDEB]/70 cursor-pointer transition-colors">
                <input
                  type="checkbox"
                  checked={markUnscannedAsMissing}
                  onChange={(e) => setMarkUnscannedAsMissing(e.target.checked)}
                  className="mt-0.5 rounded border-[#E51227]/50 text-[#E51227] focus:ring-[#E51227]"
                />
                <div>
                  <span className="text-xs font-semibold text-[#930012] block">
                    Mark unscanned assets as Missing
                  </span>
                  <p className="text-xs text-[#930012]/80 mt-0.5">
                    Updates status to Missing for {unscannedCount} unscanned assets.
                  </p>
                </div>
              </label>
            </div>

            {/* Closure Notes */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reconcile-signoff-notes"
                className="text-xs font-medium text-[#171717]"
              >
                Auditor reconciliation sign-off notes
              </label>
              <textarea
                id="reconcile-signoff-notes"
                rows={2}
                value={reconciliationNotes}
                onChange={(e) => setReconciliationNotes(e.target.value)}
                placeholder="Audit approved. Discrepancies verified with floor managers."
                className="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] resize-none focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>
          </div>

          {/* Footer Actions */}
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
              disabled={loading}
              className="h-9 px-4 bg-[#097350] text-white text-[13px] font-medium rounded-md hover:bg-[#075c40] disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? "Reconciling..." : "Approve & reconcile"}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
