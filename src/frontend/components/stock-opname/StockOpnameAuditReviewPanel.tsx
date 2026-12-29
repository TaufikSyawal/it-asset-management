"use client";

import React from "react";
import { PhysicalCondition } from "@/shared/types";
import {
  CheckCircle2,
  Camera,
  ClipboardCheck,
  RefreshCw,
  X,
  User,
  MapPin,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { PendingAuditState, ConfirmedAuditState } from "./types";

interface StockOpnameAuditReviewPanelProps {
  pendingAudit: PendingAuditState | null;
  auditSuccessConfirmation: ConfirmedAuditState | null;
  sessionNumber: string;
  auditorName: string;
  isConfirming: boolean;
  onChangePending: React.Dispatch<React.SetStateAction<PendingAuditState | null>>;
  onConfirm: () => void;
  onRescan: () => void;
  onCancel: () => void;
  onScanNext: () => void;
}

export default function StockOpnameAuditReviewPanel({
  pendingAudit,
  auditSuccessConfirmation,
  sessionNumber,
  auditorName,
  isConfirming,
  onChangePending,
  onConfirm,
  onRescan,
  onCancel,
  onScanNext,
}: StockOpnameAuditReviewPanelProps) {
  return (
    <>
      {auditSuccessConfirmation && (
        <div className="bg-emerald-50/80 border border-emerald-300 rounded-lg p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-300">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-emerald-950">
                    Audit Successfully Confirmed
                  </h4>
                  <span className="font-mono font-num text-xs font-semibold px-2 py-0.5 rounded bg-emerald-200 text-emerald-900">
                    {auditSuccessConfirmation.assetTag}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">
                    {auditSuccessConfirmation.status}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mt-1">
                  <strong>{auditSuccessConfirmation.assetName}</strong> • Audited Location:{" "}
                  <strong>{auditSuccessConfirmation.location}</strong> • Condition:{" "}
                  <strong>{auditSuccessConfirmation.condition}</strong>
                </p>
                <p className="text-[11px] text-emerald-700/80 mt-0.5">
                  {auditSuccessConfirmation.message} at {auditSuccessConfirmation.timestamp}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={onScanNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#097350] text-white text-xs font-semibold rounded-md hover:bg-[#075c40] transition-colors"
              >
                <Camera className="w-4 h-4" />
                Scan Next Asset
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingAudit && (
        <div className="bg-white rounded-lg border-2 border-[#5B0017] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-brand-50 text-[#5B0017] border border-brand-200">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#171717]">
                    Asset Audit Review & Verification
                  </h3>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                      pendingAudit.isUnexpected
                        ? "bg-indigo-100 text-indigo-800 border border-indigo-200"
                        : pendingAudit.hasLocationMismatch
                        ? "bg-amber-100 text-amber-800 border border-amber-200"
                        : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    }`}
                  >
                    {pendingAudit.isUnexpected
                      ? "Unexpected (Not in scope)"
                      : pendingAudit.hasLocationMismatch
                      ? "Location Discrepancy"
                      : "Expected Asset"}
                  </span>
                </div>
                <p className="text-xs text-[#737373] mt-0.5">
                  Review physical condition and location below. No changes are saved until you
                  click <strong>Confirm Audit</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={onRescan}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-[#525252] text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
                title="Discard scan and reactivate camera"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#737373]" />
                Rescan
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-[#525252] text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
                title="Cancel audit and turn off camera"
              >
                <X className="w-3.5 h-3.5 text-[#737373]" />
                Cancel
              </button>
            </div>
          </div>

          <div className="p-4 bg-[#F5F5F5] rounded-lg border border-[#E5E5E5] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
                Asset Tag
              </span>
              <div className="font-mono font-num text-sm font-semibold text-[#171717] mt-0.5 flex items-center gap-2">
                <span>{pendingAudit.asset.assetTag}</span>
                {pendingAudit.asset.company && (
                  <EntityBadge code={pendingAudit.asset.company.code} size="xs" />
                )}
              </div>
              <p className="text-[#525252] font-medium mt-1 truncate">
                {pendingAudit.asset.assetName}
              </p>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
                Hardware Model & Serial
              </span>
              <p className="text-[#171717] font-medium mt-0.5 truncate">
                {pendingAudit.asset.model || "Standard Asset"}
              </p>
              <p className="text-[#737373] font-mono font-num text-[11px] mt-0.5">
                SN: {pendingAudit.asset.serialNumber || "None"}
              </p>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-tight block">
                Registered Custodian
              </span>
              <p className="text-[#171717] font-medium mt-0.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#737373]" />
                {pendingAudit.expectedEmployeeName || "Unassigned / Pool"}
              </p>
              <span className="text-[#737373] text-[11px]">
                Category: {pendingAudit.asset.category}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-white rounded-lg border border-[#E5E5E5] space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#737373]" />
                  Audit Location
                </label>
                <span className="text-[10px] text-[#737373]">
                  Expected: <strong>{pendingAudit.expectedLocation}</strong>
                </span>
              </div>
              <input
                type="text"
                value={pendingAudit.actualLocation}
                onChange={(e) => {
                  const loc = e.target.value;
                  onChangePending((prev) =>
                    prev
                      ? {
                          ...prev,
                          actualLocation: loc,
                          hasLocationMismatch:
                            loc.trim().toLowerCase() !== prev.expectedLocation.trim().toLowerCase(),
                        }
                      : null
                  );
                }}
                placeholder="e.g. Server Room Floor 3"
                className="w-full px-3 py-2 text-xs border border-[#E5E5E5] rounded-md bg-[#F5F5F5] focus:bg-white focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none transition-colors font-medium"
              />
              {pendingAudit.hasLocationMismatch && (
                <p className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Location differs from snapshot. Will record as location discrepancy.
                </p>
              )}
            </div>

            <div className="p-4 bg-white rounded-lg border border-[#E5E5E5] space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#737373]" />
                  Physical Condition
                </label>
                <span className="text-[10px] text-[#737373]">
                  Expected: <strong>{pendingAudit.expectedCondition}</strong>
                </span>
              </div>
              <Select
                value={pendingAudit.actualCondition}
                onValueChange={(val) => {
                  const cond = val as PhysicalCondition;
                  onChangePending((prev) =>
                    prev
                      ? {
                          ...prev,
                          actualCondition: cond,
                          hasConditionMismatch: cond !== prev.expectedCondition,
                        }
                      : null
                  );
                }}
                aria-label="Actual physical condition"
                className="w-full"
                options={[
                  { value: "EXCELLENT", label: "EXCELLENT (Pristine, no defects)" },
                  { value: "GOOD", label: "GOOD (Normal wear, fully functional)" },
                  { value: "FAIR", label: "FAIR (Noticeable scratches/wear, operable)" },
                  { value: "POOR", label: "POOR (Degraded, functional issues)" },
                  { value: "DAMAGED", label: "DAMAGED (Hardware broken, repair required)" },
                ]}
              />
              {pendingAudit.hasConditionMismatch && (
                <p className="text-[11px] text-[#283890] bg-[#EEF2FC] px-2.5 py-1 rounded-md flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 shrink-0 text-[#3C61BE]" />
                  Condition updated from baseline snapshot.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#525252]">
              Auditor Field Notes (Optional)
            </label>
            <input
              type="text"
              value={pendingAudit.actualNotes}
              onChange={(e) => {
                const notes = e.target.value;
                onChangePending((prev) => (prev ? { ...prev, actualNotes: notes } : null));
              }}
              placeholder="Add observations, accessory checks, or maintenance notes..."
              className="w-full px-3 py-2 text-xs border border-[#E5E5E5] rounded-md bg-[#F5F5F5] focus:bg-white focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none transition-colors"
            />
          </div>

          {pendingAudit.isUnexpected && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-semibold">Unexpected Asset Notice</strong>
                This asset was not included in the original snapshot for session {sessionNumber}.
                Confirming will register it as an audited extra asset.
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E5E5E5]">
            <div className="text-[11px] text-[#737373]">
              Auditing as: <strong className="text-[#171717]">{auditorName}</strong>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="w-full sm:w-auto px-4 py-2 rounded-md border border-[#E5E5E5] bg-white text-[#525252] text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onRescan}
                className="w-full sm:w-auto px-4 py-2 rounded-md border border-[#E5E5E5] bg-[#F5F5F5] text-[#171717] text-xs font-medium hover:bg-neutral-200 transition-colors flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Rescan
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isConfirming}
                className="w-full sm:w-auto px-6 py-2 rounded-md bg-[#097350] text-white text-xs font-semibold hover:bg-[#075c40] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {isConfirming ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Recording Audit...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm Audit
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
