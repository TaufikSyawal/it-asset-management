"use client";

import React from "react";
import { AssetDTO, StockOpnameSessionDTO } from "@/shared/types";
import { QrCode, Printer, Plus, RefreshCw, CheckCircle2 } from "lucide-react";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";

interface StockOpnameSessionListProps {
  sessions: StockOpnameSessionDTO[];
  loading: boolean;
  canManage: boolean;
  assets: AssetDTO[];
  onRefresh: () => void;
  onSelectSession: (id: string) => void;
  onOpenNewSession: () => void;
  onOpenLabelModal: (assets: AssetDTO[]) => void;
  onExportSession: (id: string) => void;
  onDeleteSession: (session: StockOpnameSessionDTO, e: React.MouseEvent) => void;
}

export default function StockOpnameSessionList({
  sessions,
  loading,
  canManage,
  assets,
  onRefresh,
  onSelectSession,
  onOpenNewSession,
  onOpenLabelModal,
  onExportSession,
  onDeleteSession,
}: StockOpnameSessionListProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-[#F5F5F5] border border-[#E5E5E5] rounded-md text-[#5B0017] shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-base text-[#171717]">
              Stock Opname & Physical Audit
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Verify physical hardware across operating entities using QR scanning, discrepancy
              tracking, and audit reconciliation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenLabelModal(assets)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F5F5F5] text-[#525252] border border-[#E5E5E5] rounded-md text-xs font-medium transition-colors"
          >
            <Printer className="w-4 h-4 text-[#737373]" />
            Print All QR Labels
          </button>

          {canManage && (
            <button
              type="button"
              onClick={onOpenNewSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Audit Session
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
          <h3 className="font-semibold text-xs text-[#171717]">
            Audit Sessions (<span className="font-num">{sessions.length}</span>)
          </h3>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-md text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
            title="Refresh sessions list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-[#737373] text-xs flex flex-col items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#5B0017] border-t-transparent rounded-full animate-spin mb-2" />
            Loading audit sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-16 text-center text-[#737373] text-xs space-y-3">
            <p>No Stock Opname audit sessions initialized yet.</p>
            {canManage && (
              <button
                type="button"
                onClick={onOpenNewSession}
                className="px-4 py-2 bg-[#5B0017] text-white rounded-md text-xs font-semibold hover:bg-[#881237] transition-colors"
              >
                Create First Audit Session
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F5F5F5] text-[#525252] font-semibold uppercase tracking-wider text-[10px] border-b border-[#E5E5E5]">
                <tr>
                  <th className="py-3 px-4">Session Number</th>
                  <th className="py-3 px-4">Title & Scope</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Audit Progress</th>
                  <th className="py-3 px-4">Discrepancies</th>
                  <th className="py-3 px-4">Auditor</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {sessions.map((s) => {
                  const isCompleted = s.status === "COMPLETED";
                  const stats = s.stats || {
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

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onSelectSession(s.id)}
                      className="hover:bg-[#F5F5F5]/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-num font-semibold text-[#171717]">
                        {s.sessionNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#171717]">{s.title}</div>
                        <div className="text-[10px] text-[#737373] mt-0.5">
                          Loc: {s.locationScope || "ALL"} • Cat: {s.categoryScope || "ALL"}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {s.company ? (
                          <EntityBadge code={s.company.code} size="xs" />
                        ) : (
                          <span className="font-semibold text-[#525252]">ALL</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            isCompleted
                              ? "bg-[#EBF9F4] text-[#097350]"
                              : "bg-[#EEF2FC] text-[#283890]"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-[10px] text-[#737373] font-num">
                            <span>
                              {stats.scannedCount} of {stats.totalExpected}
                            </span>
                            <strong>{stats.progressPercentage}%</strong>
                          </div>
                          <div className="w-full bg-[#F0F0F0] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-[#5B0017] h-1.5 rounded-full"
                              style={{ width: `${stats.progressPercentage}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 text-[11px] font-num">
                          {stats.locationMismatchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold border border-amber-200">
                              {stats.locationMismatchCount} Loc
                            </span>
                          )}
                          {stats.userMismatchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold border border-amber-200">
                              {stats.userMismatchCount} User
                            </span>
                          )}
                          {stats.totalExpected - stats.scannedCount > 0 &&
                            (isCompleted ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold border border-rose-200">
                                {stats.totalExpected - stats.scannedCount} Miss
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-[#F5F5F5] text-[#525252] font-medium border border-[#E5E5E5]">
                                {stats.totalExpected - stats.scannedCount} Pending
                              </span>
                            ))}
                          {stats.locationMismatchCount === 0 &&
                            stats.userMismatchCount === 0 &&
                            stats.totalExpected - stats.scannedCount === 0 && (
                              <span className="text-[#097350] font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                None
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#525252]">{s.conductedBy || "Auditor"}</td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSession(s.id);
                          }}
                          className="text-xs font-semibold text-[#5B0017] hover:text-[#881237]"
                        >
                          Open Audit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExportSession(s.id);
                          }}
                          className="text-xs font-medium text-[#525252] hover:text-[#171717]"
                        >
                          Excel
                        </button>
                        {!isCompleted && canManage && (
                          <button
                            type="button"
                            onClick={(e) => onDeleteSession(s, e)}
                            className="text-xs font-medium text-[#E51227] hover:text-[#C40F21]"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
