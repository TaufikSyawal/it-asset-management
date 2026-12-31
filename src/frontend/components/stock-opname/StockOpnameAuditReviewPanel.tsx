"use client";

import React from "react";
import { PhysicalCondition, EmployeeDTO } from "@/shared/types";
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
  employees?: EmployeeDTO[];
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
  employees = [],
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
        <div className="bg-[#EBF9F4] border border-[#097350]/30 rounded-lg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-white border border-[#097350]/20 text-[#097350] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-[#171717]">
                    Audit confirmed
                  </h4>
                  <span className="font-mono font-num tabular-nums text-xs font-semibold px-2 py-0.5 rounded bg-white border border-[#E5E5E5] text-[#171717]">
                    {auditSuccessConfirmation.assetTag}
                  </span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-white text-[#097350] border border-[#097350]/30">
                    {auditSuccessConfirmation.status}
                  </span>
                </div>
                <p className="text-xs text-[#525252] mt-1">
                  <strong className="text-[#171717]">{auditSuccessConfirmation.assetName}</strong> · Location:{" "}
                  <strong className="text-[#171717]">{auditSuccessConfirmation.location}</strong> · Condition:{" "}
                  <strong className="text-[#171717]">{auditSuccessConfirmation.condition}</strong>
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#737373] mt-0.5">
                  {auditSuccessConfirmation.message} at {auditSuccessConfirmation.timestamp}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onScanNext}
              className="inline-flex items-center gap-2 h-9 px-4 bg-[#097350] text-white text-[13px] font-medium rounded-md hover:bg-[#075c40] transition-colors shrink-0 self-start sm:self-auto"
            >
              <Camera className="w-4 h-4" />
              <span>Scan next asset</span>
            </button>
          </div>
        </div>
      )}

      {pendingAudit && (
        <div className="bg-white rounded-lg border border-[#5B0017] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#E5E5E5]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-[#F5E9EC] text-[#5B0017] flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-[#171717]">
                    Asset audit review &amp; verification
                  </h3>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      pendingAudit.isUnexpected
                        ? "bg-[#EEF2FC] text-[#3C61BE]"
                        : pendingAudit.hasLocationMismatch || pendingAudit.hasUserMismatch
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#EBF9F4] text-[#097350]"
                    }`}
                  >
                    {pendingAudit.isUnexpected
                      ? "Unexpected (not in scope)"
                      : pendingAudit.hasLocationMismatch && pendingAudit.hasUserMismatch
                        ? "Location & custodian discrepancy"
                        : pendingAudit.hasLocationMismatch
                          ? "Location discrepancy"
                          : pendingAudit.hasUserMismatch
                            ? "Custodian discrepancy"
                            : "Expected asset"}
                  </span>
                </div>
                <p className="text-xs text-[#525252] mt-0.5">
                  Review physical condition and location below before saving.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={onRescan}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#E5E5E5] bg-white text-[#171717] text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
                title="Discard scan and reactivate camera"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#525252]" />
                <span>Rescan</span>
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#E5E5E5] bg-white text-[#525252] text-xs font-medium hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors"
                title="Cancel audit and turn off camera"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          <div className="p-4 bg-[#F5F5F5] rounded-md border border-[#E5E5E5] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-xs font-medium text-[#525252] block">Asset tag</span>
              <div className="font-mono font-num tabular-nums text-sm font-semibold text-[#171717] mt-1 flex items-center gap-2">
                <span>{pendingAudit.asset.assetTag}</span>
                {pendingAudit.asset.company && (
                  <EntityBadge code={pendingAudit.asset.company.code} size="xs" showDot />
                )}
              </div>
              <p className="text-[#525252] font-medium mt-1 truncate">
                {pendingAudit.asset.assetName}
              </p>
            </div>

            <div>
              <span className="text-xs font-medium text-[#525252] block">
                Hardware model &amp; serial
              </span>
              <p className="text-[#171717] font-medium mt-1 truncate">
                {pendingAudit.asset.model || "Standard asset"}
              </p>
              <p className="text-[#525252] font-mono font-num tabular-nums text-xs mt-0.5">
                SN: {pendingAudit.asset.serialNumber || "None"}
              </p>
            </div>

            <div>
              <span className="text-xs font-medium text-[#525252] block">
                Registered custodian
              </span>
              <p className="text-[#171717] font-medium mt-1 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#737373]" />
                <span>{pendingAudit.expectedEmployeeName || "Unassigned / Pool"}</span>
              </p>
              <span className="text-[#525252] text-xs mt-0.5 block">
                Category: {pendingAudit.asset.category}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-white rounded-md border border-[#E5E5E5] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#737373]" />
                  <span>Audit location</span>
                </label>
                <span className="text-xs text-[#525252]">
                  Expected: <strong className="text-[#171717]">{pendingAudit.expectedLocation}</strong>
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
                className="w-full h-9 px-3 text-[13px] border border-[#E5E5E5] rounded-md bg-white text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
              {pendingAudit.hasLocationMismatch && (
                <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-2.5 py-1.5 rounded flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  <span>Location differs from snapshot. Will record as discrepancy.</span>
                </p>
              )}
            </div>

            <div className="p-4 bg-white rounded-md border border-[#E5E5E5] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#737373]" />
                  <span>Physical condition</span>
                </label>
                <span className="text-xs text-[#525252]">
                  Expected: <strong className="text-[#171717]">{pendingAudit.expectedCondition}</strong>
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
                  { value: "EXCELLENT", label: "Excellent (Pristine, no defects)" },
                  { value: "GOOD", label: "Good (Normal wear, functional)" },
                  { value: "FAIR", label: "Fair (Minor wear, operable)" },
                  { value: "POOR", label: "Poor (Functional issues)" },
                  { value: "DAMAGED", label: "Damaged (Repair required)" },
                ]}
              />
              {pendingAudit.hasConditionMismatch && (
                <p className="text-xs text-[#3C61BE] bg-[#EEF2FC] px-2.5 py-1.5 rounded flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#3C61BE]" />
                  <span>Condition updated from baseline snapshot.</span>
                </p>
              )}
            </div>
          </div>

            <div className="p-4 bg-white rounded-md border border-[#E5E5E5] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#737373]" />
                  <span>Observed custodian</span>
                </label>
                <span className="text-xs text-[#525252]">
                  Expected: <strong className="text-[#171717]">{pendingAudit.expectedEmployeeName || "Unassigned"}</strong>
                </span>
              </div>
              <Select
                value={pendingAudit.actualEmployeeId ?? "__UNASSIGNED__"}
                onValueChange={(val) => {
                  const nextEmpId = val === "__UNASSIGNED__" ? null : val;
                  onChangePending((prev) =>
                    prev
                      ? {
                          ...prev,
                          actualEmployeeId: nextEmpId,
                          hasUserMismatch:
                            (prev.expectedEmployeeId || null) !== nextEmpId,
                        }
                      : null
                  );
                }}
                aria-label="Observed custodian"
                className="w-full"
                options={[
                  { value: "__UNASSIGNED__", label: "Unassigned / Pool" },
                  ...employees
                    .filter((e) => e.status !== "INACTIVE" || e.id === pendingAudit.expectedEmployeeId)
                    .map((e) => ({
                      value: e.id,
                      label: `${e.name} (${e.employeeId})`,
                    })),
                ]}
              />
              {pendingAudit.hasUserMismatch && (
                <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-2.5 py-1.5 rounded flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                  <span>Custodian differs from snapshot. Will record as assignee discrepancy.</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#171717]">
                Auditor field notes <span className="text-[#737373] font-normal">(optional)</span>
              </label>
            <input
              type="text"
              value={pendingAudit.actualNotes}
              onChange={(e) => {
                const notes = e.target.value;
                onChangePending((prev) => (prev ? { ...prev, actualNotes: notes } : null));
              }}
              placeholder="Add observations, accessory checks, or maintenance notes..."
              className="w-full h-9 px-3 text-[13px] border border-[#E5E5E5] rounded-md bg-white text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
            />
          </div>

          {pendingAudit.isUnexpected && (
            <div className="p-3 bg-[#EEF2FC] border border-[#3C61BE]/30 rounded-md text-xs text-[#3C61BE] flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-semibold text-[#171717]">Unexpected asset notice</strong>
                This asset was not included in the original snapshot for session {sessionNumber}.
                Confirming will register it as an audited extra asset.
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#F0F0F0]">
            <div className="text-xs text-[#525252]">
              Auditing as <strong className="font-medium text-[#171717]">{auditorName}</strong>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="h-9 px-4 rounded-md border border-[#E5E5E5] bg-white text-[#171717] text-[13px] font-medium hover:bg-[#F5F5F5] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onRescan}
                className="h-9 px-4 rounded-md border border-[#E5E5E5] bg-[#F5F5F5] text-[#171717] text-[13px] font-medium hover:bg-[#E5E5E5] transition-colors inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Rescan</span>
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isConfirming}
                className="h-9 px-5 rounded-md bg-[#097350] text-white text-[13px] font-medium hover:bg-[#075c40] disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
              >
                {isConfirming ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Recording...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm audit</span>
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
