"use client";

import React, { useState } from "react";
import { AssetDTO, StockOpnameSessionDTO } from "@/shared/types";
import { Printer, Plus, RefreshCw, CheckCircle2, Search } from "lucide-react";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";

interface StockOpnameSessionListProps {
  sessions: StockOpnameSessionDTO[];
  loading: boolean;
  canManage: boolean;
  canExport: boolean;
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
  canExport,
  assets,
  onRefresh,
  onSelectSession,
  onOpenNewSession,
  onOpenLabelModal,
  onExportSession,
  onDeleteSession,
}: StockOpnameSessionListProps) {
  const [statusTab, setStatusTab] = useState<"ALL" | "IN_PROGRESS" | "COMPLETED">("ALL");
  const [search, setSearch] = useState("");

  const inProgressCount = sessions.filter((s) => s.status !== "COMPLETED").length;
  const completedCount = sessions.filter((s) => s.status === "COMPLETED").length;
  const openDiscrepancies = sessions.reduce((sum, s) => {
    const st = s.stats;
    if (!st) return sum;
    return (
      sum +
      (st.locationMismatchCount || 0) +
      (st.userMismatchCount || 0) +
      (s.status === "COMPLETED" ? st.missingCount || 0 : 0)
    );
  }, 0);

  const filteredSessions = sessions.filter((s) => {
    if (statusTab === "IN_PROGRESS" && s.status === "COMPLETED") return false;
    if (statusTab === "COMPLETED" && s.status !== "COMPLETED") return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.sessionNumber.toLowerCase().includes(q) ||
      s.title.toLowerCase().includes(q) ||
      (s.conductedBy && s.conductedBy.toLowerCase().includes(q)) ||
      (s.company?.code && s.company.code.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => onOpenLabelModal(assets)}
          className="h-8 px-3 bg-white hover:bg-[#F5F5F5] text-[#171717] border border-[#E5E5E5] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Printer className="w-4 h-4 text-[#525252]" />
          <span>Print all QR labels</span>
        </button>

        {canManage && (
          <button
            type="button"
            onClick={onOpenNewSession}
            className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New audit session</span>
          </button>
        )}
      </div>

      {/* 1. Unified 4-Tile Audit Summary Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Total sessions</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#171717]">
            {sessions.length}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Active in progress</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#3C61BE]">
            {inProgressCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Completed &amp; reconciled</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#097350]">
            {completedCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Open discrepancies</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#B45309]">
            {openDiscrepancies}
          </dd>
        </div>
      </dl>

      {/* 2. Unified Audit Sessions Table Card */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center p-0.5 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5"
            role="tablist"
            aria-label="Filter sessions by status"
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "ALL"}
              onClick={() => setStatusTab("ALL")}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs transition-colors whitespace-nowrap ${
                statusTab === "ALL"
                  ? "bg-[#F5E9EC] text-[#5B0017] font-semibold"
                  : "text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              <span>All</span>
              <span className="font-mono font-num tabular-nums">{sessions.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "IN_PROGRESS"}
              onClick={() => setStatusTab("IN_PROGRESS")}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs transition-colors whitespace-nowrap ${
                statusTab === "IN_PROGRESS"
                  ? "bg-[#F5E9EC] text-[#5B0017] font-semibold"
                  : "text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              <span>In progress</span>
              <span className="font-mono font-num tabular-nums">{inProgressCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === "COMPLETED"}
              onClick={() => setStatusTab("COMPLETED")}
              className={`inline-flex items-center gap-1.5 h-7 px-3 rounded text-xs transition-colors whitespace-nowrap ${
                statusTab === "COMPLETED"
                  ? "bg-[#F5E9EC] text-[#5B0017] font-semibold"
                  : "text-[#525252] hover:text-[#171717] font-medium"
              }`}
            >
              <span>Completed</span>
              <span className="font-mono font-num tabular-nums">{completedCount}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-[260px]">
              <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search session number, title, or auditor..."
                className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh audit sessions"
              title="Refresh sessions list"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-white border border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Sessions Table */}
        {loading ? (
          <div className="py-16 text-center text-[#737373] text-xs flex flex-col items-center justify-center">
            <div className="w-6 h-6 border-2 border-[#5B0017] border-t-transparent rounded-full animate-spin mb-2" />
            Loading audit sessions...
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="py-16 text-center text-[#737373] text-xs space-y-3">
            <p>
              {sessions.length === 0
                ? "No Stock Opname audit sessions initialized yet."
                : "No audit sessions match the active filter."}
            </p>
            {sessions.length === 0 && canManage && (
              <button
                type="button"
                onClick={onOpenNewSession}
                className="px-4 py-2 bg-[#5B0017] text-white rounded-md text-xs font-medium hover:bg-[#881237] transition-colors"
              >
                Create first audit session
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Session number
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Title &amp; scope
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Entity
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Audit progress
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Discrepancies
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Auditor
                  </th>
                  <th className="py-2.5 pl-3 pr-4 text-right text-xs font-medium text-[#525252] whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {filteredSessions.map((s) => {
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

                  const remainingExpected = Math.max(0, stats.totalExpected - stats.scannedCount);

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onSelectSession(s.id)}
                      className="hover:bg-[#F5F5F5]/60 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 pl-4 pr-3 font-mono font-num tabular-nums text-xs font-semibold text-[#171717] whitespace-nowrap">
                        {s.sessionNumber}
                      </td>
                      <td className="py-3.5 px-3 min-w-[180px]">
                        <div className="text-[13px] font-semibold text-[#171717]">{s.title}</div>
                        <div className="text-xs text-[#737373] mt-0.5">
                          {s.locationScope && s.locationScope !== "ALL"
                            ? s.locationScope
                            : "All locations"}{" "}
                          ·{" "}
                          {s.categoryScope && s.categoryScope !== "ALL"
                            ? s.categoryScope
                            : "All categories"}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {s.company ? (
                          <EntityBadge code={s.company.code} size="xs" />
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] text-xs font-medium text-[#525252]">
                            All entities
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${
                            isCompleted
                              ? "bg-[#EBF9F4] text-[#097350]"
                              : "bg-[#EEF2FC] text-[#3C61BE]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCompleted ? "bg-[#097350]" : "bg-[#3C61BE]"
                            }`}
                          />
                          {isCompleted ? "Completed" : "In progress"}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="w-24 space-y-1">
                          <div className="flex justify-between text-xs text-[#525252] font-mono font-num tabular-nums">
                            <span>
                              {stats.scannedCount} of {stats.totalExpected}
                            </span>
                            <strong className="text-[#171717]">{stats.progressPercentage}%</strong>
                          </div>
                          <div className="w-full bg-[#F0F0F0] rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-[#5B0017] h-1.5 rounded-full"
                              style={{ width: `${stats.progressPercentage}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1 text-xs font-mono font-num tabular-nums">
                          {stats.locationMismatchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-medium">
                              {stats.locationMismatchCount} Loc
                            </span>
                          )}
                          {stats.userMismatchCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-medium">
                              {stats.userMismatchCount} User
                            </span>
                          )}
                          {remainingExpected > 0 &&
                            (isCompleted ? (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#FFEDEB] text-[#930012] font-medium">
                                {remainingExpected} Miss
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] text-[#525252] font-medium">
                                {remainingExpected} Pending
                              </span>
                            ))}
                          {stats.locationMismatchCount === 0 &&
                            stats.userMismatchCount === 0 &&
                            remainingExpected === 0 && (
                              <span className="text-[#097350] font-medium font-sans inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                None
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[13px] text-[#171717] whitespace-nowrap">
                        {s.conductedBy || "Auditor"}
                      </td>
                      <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSession(s.id);
                          }}
                          className="text-xs font-semibold text-[#5B0017] hover:text-[#881237]"
                        >
                          Open audit
                        </button>
                        {canExport && (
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
                        )}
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
