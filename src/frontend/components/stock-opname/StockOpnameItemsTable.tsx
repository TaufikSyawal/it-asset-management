"use client";

import React, { useState, useEffect } from "react";
import { AssetDTO, StockOpnameItemDTO, StockOpnameSessionDTO } from "@/shared/types";
import { Search } from "lucide-react";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { StockOpnameItemTab } from "./types";

interface StockOpnameItemsTableProps {
  sessionId: string;
  items: StockOpnameItemDTO[];
  stats: NonNullable<StockOpnameSessionDTO["stats"]>;
  isCompleted: boolean;
  onViewDetails: (asset: AssetDTO) => void;
}

export default function StockOpnameItemsTable({
  sessionId,
  items,
  stats,
  isCompleted,
  onViewDetails,
}: StockOpnameItemsTableProps) {
  const [itemTab, setItemTab] = useState<StockOpnameItemTab>("ALL");
  const [itemSearch, setItemSearch] = useState("");

  useEffect(() => {
    setItemTab("ALL");
    setItemSearch("");
  }, [sessionId]);

  const filteredItems = items.filter((item) => {
    if (
      itemTab === "VERIFIED" &&
      (item.isUnexpected || item.verificationStatus !== "VERIFIED")
    ) {
      return false;
    }
    if (itemTab === "LOCATION_MISMATCH" && item.verificationStatus !== "MISMATCH_LOCATION")
      return false;
    if (itemTab === "USER_MISMATCH" && item.verificationStatus !== "MISMATCH_USER") return false;
    if (
      itemTab === "MISSING" &&
      (item.isUnexpected ||
        (item.verificationStatus !== "MISSING" && item.verificationStatus !== "PENDING"))
    ) {
      return false;
    }
    if (itemTab === "UNEXPECTED" && !item.isUnexpected) return false;

    if (!itemSearch.trim()) return true;
    const q = itemSearch.trim().toLowerCase();
    return (
      item.asset.assetTag.toLowerCase().includes(q) ||
      item.asset.assetName.toLowerCase().includes(q) ||
      (item.asset.serialNumber && item.asset.serialNumber.toLowerCase().includes(q)) ||
      (item.discrepancyNotes && item.discrepancyNotes.toLowerCase().includes(q))
    );
  });

  const pendingOrMissingCount = Math.max(0, stats.totalExpected - stats.scannedCount);

  const tabs: Array<{ id: StockOpnameItemTab; label: string }> = [
    { id: "ALL", label: `All scope (${items.length})` },
    { id: "VERIFIED", label: `Verified (${stats.verifiedCount})` },
    { id: "LOCATION_MISMATCH", label: `Location diff (${stats.locationMismatchCount})` },
    { id: "USER_MISMATCH", label: `User diff (${stats.userMismatchCount})` },
    {
      id: "MISSING",
      label: `${isCompleted ? "Missing" : "Pending"} (${pendingOrMissingCount})`,
    },
    { id: "UNEXPECTED", label: `Unexpected (${stats.unexpectedCount})` },
  ];

  const formatTime = (iso?: string | null) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5 flex-wrap"
          role="tablist"
          aria-label="Filter audited items by status"
        >
          {tabs.map((tab) => {
            const active = itemTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setItemTab(tab.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                    : "text-[#525252] border border-transparent hover:text-[#171717]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={itemSearch}
            onChange={(e) => setItemSearch(e.target.value)}
            placeholder="Search tag, device, or serial..."
            aria-label="Search tag, device, or serial"
            className="w-full h-8 pl-9 pr-3 border border-[#E5E5E5] rounded-md text-[13px] bg-white text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
          />
        </div>
      </div>

      {/* Dense Scannable Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
              <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                Asset tag
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Device &amp; serial
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Entity
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Expected location
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Actual location
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Custodian
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Condition
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                Status
              </th>
              <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                Scanned
              </th>
              <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F0]">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 px-4 text-center text-xs text-[#737373]">
                  No audit items found matching the selected tab and filters.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const isLocationDiff = item.verificationStatus === "MISMATCH_LOCATION";
                const isUserDiff = item.verificationStatus === "MISMATCH_USER";
                const isVerified = item.verificationStatus === "VERIFIED";
                const isMissing =
                  item.verificationStatus === "MISSING" ||
                  (isCompleted && item.verificationStatus === "PENDING");
                const conditionText = (item.actualCondition || item.expectedCondition || "GOOD")
                  .toLowerCase()
                  .replace(/^\w/, (c) => c.toUpperCase());

                return (
                  <tr key={item.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717]">
                          {item.asset.assetTag}
                        </span>
                        {item.scanCount > 1 && (
                          <span className="text-[11px] font-medium text-[#92400E] bg-[#FEF3C7] px-1.5 py-0.5 rounded">
                            {item.scanCount}x
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <p className="text-[13px] font-medium text-[#171717] max-w-[220px] truncate">
                        {item.asset.assetName}
                      </p>
                      <p className="text-xs font-mono font-num tabular-nums text-[#737373]">
                        {item.asset.serialNumber || "No serial"}
                      </p>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <EntityBadge code={item.asset.company?.code} size="xs" showDot />
                    </td>

                    <td className="py-3 px-3 text-[13px] text-[#525252] whitespace-nowrap">
                      {item.expectedLocation || "—"}
                    </td>

                    <td className="py-3 px-3 text-[13px] whitespace-nowrap">
                      {item.scannedAt ? (
                        <span
                          className={
                            isLocationDiff
                              ? "font-medium text-[#B45309]"
                              : "text-[#171717]"
                          }
                        >
                          {item.actualLocation || "Same"}
                        </span>
                      ) : (
                        <span className="text-[#737373]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-[13px] whitespace-nowrap">
                      {(() => {
                        const expectedName =
                          item.expectedEmployee?.name ||
                          item.asset.assignedEmployee?.name ||
                          null;
                        const actualName = item.actualEmployee?.name || null;
                        const showFoundMismatch =
                          Boolean(item.scannedAt) &&
                          ((actualName && actualName !== expectedName) ||
                            (!actualName &&
                              item.verificationStatus === "MISMATCH_USER"));

                        return (
                          <>
                            <div className="text-[#171717]">
                              {expectedName || (
                                <span className="text-[#737373]">Unassigned</span>
                              )}
                            </div>
                            {showFoundMismatch && (
                              <div className="text-[11px] text-[#B45309]">
                                Found: {actualName || "Unassigned"}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          item.actualCondition === "DAMAGED" ||
                          item.actualCondition === "POOR"
                            ? "bg-[#FFEDEB] text-[#930012]"
                            : "bg-[#F5F5F5] text-[#525252]"
                        }`}
                      >
                        {conditionText}
                      </span>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.isUnexpected || item.verificationStatus === "UNREGISTERED" ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3C61BE] bg-[#EEF2FC] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#3C61BE]" />
                          Unexpected
                        </span>
                      ) : isVerified ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#097350] bg-[#EBF9F4] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D]" />
                          Verified
                        </span>
                      ) : isLocationDiff ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" />
                          Location diff
                        </span>
                      ) : isUserDiff ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]" />
                          Assignee diff
                        </span>
                      ) : isMissing ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#930012] bg-[#FFEDEB] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#E51227]" />
                          Missing
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] bg-[#F5F5F5] px-2 py-0.5 rounded-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#737373]" />
                          Pending
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className="text-xs font-mono font-num tabular-nums text-[#525252]">
                        {formatTime(item.scannedAt)}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewDetails(item.asset)}
                        className="text-xs font-medium text-[#5B0017] hover:text-[#881237] transition-colors"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
