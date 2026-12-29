"use client";

import React, { useState, useEffect } from "react";
import { AssetDTO, StockOpnameItemDTO, StockOpnameSessionDTO } from "@/shared/types";
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Clock,
} from "lucide-react";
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
    if (itemTab === "VERIFIED" && item.verificationStatus !== "VERIFIED") return false;
    if (itemTab === "LOCATION_MISMATCH" && item.verificationStatus !== "MISMATCH_LOCATION")
      return false;
    if (itemTab === "USER_MISMATCH" && item.verificationStatus !== "MISMATCH_USER") return false;
    if (
      itemTab === "MISSING" &&
      item.verificationStatus !== "MISSING" &&
      !(isCompleted && item.verificationStatus === "PENDING")
    ) {
      return false;
    }
    if (itemTab === "UNEXPECTED" && !item.isUnexpected) return false;

    if (!itemSearch) return true;
    const q = itemSearch.toLowerCase();
    return (
      item.asset.assetTag.toLowerCase().includes(q) ||
      item.asset.assetName.toLowerCase().includes(q) ||
      (item.asset.serialNumber && item.asset.serialNumber.toLowerCase().includes(q)) ||
      (item.discrepancyNotes && item.discrepancyNotes.toLowerCase().includes(q))
    );
  });

  return (
    <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
      <div className="p-3.5 sm:p-4 border-b border-[#E5E5E5] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setItemTab("ALL")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "ALL"
                ? "bg-[#5B0017] text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            All Scope ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setItemTab("VERIFIED")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "VERIFIED"
                ? "bg-[#097350] text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            Verified ({stats.verifiedCount})
          </button>
          <button
            type="button"
            onClick={() => setItemTab("LOCATION_MISMATCH")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "LOCATION_MISMATCH"
                ? "bg-amber-600 text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            Location Diff ({stats.locationMismatchCount})
          </button>
          <button
            type="button"
            onClick={() => setItemTab("USER_MISMATCH")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "USER_MISMATCH"
                ? "bg-amber-600 text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            User Diff ({stats.userMismatchCount})
          </button>
          <button
            type="button"
            onClick={() => setItemTab("MISSING")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "MISSING"
                ? isCompleted
                  ? "bg-[#E51227] text-white"
                  : "bg-[#171717] text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            {isCompleted ? "Missing" : "Pending"} ({stats.totalExpected - stats.scannedCount})
          </button>
          <button
            type="button"
            onClick={() => setItemTab("UNEXPECTED")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              itemTab === "UNEXPECTED"
                ? "bg-[#3C61BE] text-white"
                : "text-[#525252] hover:bg-[#F5F5F5]"
            }`}
          >
            Unexpected ({stats.unexpectedCount})
          </button>
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={itemSearch}
            onChange={(e) => setItemSearch(e.target.value)}
            placeholder="Search audit items..."
            className="w-full pl-8 pr-3 py-1.5 border border-[#E5E5E5] rounded-md text-xs bg-[#F5F5F5] focus:bg-white focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#F5F5F5] text-[#525252] font-semibold uppercase tracking-wider text-[10px] border-b border-[#E5E5E5]">
            <tr>
              <th className="py-2.5 px-3">Asset Tag</th>
              <th className="py-2.5 px-3">Device & Entity</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Location (Expected vs Actual)</th>
              <th className="py-2.5 px-3">Custodian</th>
              <th className="py-2.5 px-3">Condition</th>
              <th className="py-2.5 px-3">Audit Details</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F0]">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#737373] text-xs">
                  No audit items found matching the selected tab and filters.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const isLocationDiff = item.verificationStatus === "MISMATCH_LOCATION";
                const isUserDiff = item.verificationStatus === "MISMATCH_USER";
                const isVerified = item.verificationStatus === "VERIFIED";

                return (
                  <tr key={item.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-num font-semibold text-[#171717]">
                      <div>{item.asset.assetTag}</div>
                      {item.scanCount > 1 && (
                        <span className="text-[9px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                          Scanned {item.scanCount}x
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-medium text-[#171717]">{item.asset.assetName}</div>
                      <div className="text-[10px] text-[#737373] flex items-center gap-1.5 mt-0.5">
                        <EntityBadge code={item.asset.company.code} size="xs" />
                        <span>•</span>
                        <span>{item.asset.category}</span>
                        <span>•</span>
                        <span className="font-num">SN: {item.asset.serialNumber || "N/A"}</span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#097350] bg-[#EBF9F4] px-2 py-0.5 rounded-full border border-[#1BB17D]/30">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#097350]" />
                          Verified
                        </span>
                      ) : isLocationDiff ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Location Diff
                        </span>
                      ) : isUserDiff ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Assignee Diff
                        </span>
                      ) : item.isUnexpected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#283890] bg-[#EEF2FC] px-2 py-0.5 rounded-full border border-[#3C61BE]/30">
                          <Layers className="w-3.5 h-3.5 text-[#3C61BE]" />
                          Unexpected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525252] bg-[#F5F5F5] px-2 py-0.5 rounded-full border border-[#E5E5E5]">
                          <Clock className="w-3.5 h-3.5 text-[#737373]" />
                          Pending
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] text-[#737373]">
                          Exp:{" "}
                          <span className="font-medium text-[#525252]">
                            {item.expectedLocation || "N/A"}
                          </span>
                        </div>
                        {item.scannedAt && (
                          <div
                            className={`text-[11px] font-medium ${
                              isLocationDiff ? "text-amber-700 font-semibold" : "text-[#171717]"
                            }`}
                          >
                            Act: {item.actualLocation || "Same"}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="text-[#525252] font-medium">
                        {item.asset.assignedEmployee?.name || "Unassigned"}
                      </div>
                      {item.actualEmployee &&
                        item.actualEmployee.name !== item.asset.assignedEmployee?.name && (
                          <div className="text-[10px] text-amber-700 font-semibold">
                            Found with: {item.actualEmployee.name}
                          </div>
                        )}
                    </td>

                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          item.actualCondition === "DAMAGED" || item.actualCondition === "POOR"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-[#F5F5F5] text-[#525252]"
                        }`}
                      >
                        {item.actualCondition || item.expectedCondition || "GOOD"}
                      </span>
                    </td>

                    <td className="py-2.5 px-3">
                      {item.scannedAt ? (
                        <div className="space-y-0.5 text-[10px] text-[#737373]">
                          <div>Scanned: {new Date(item.scannedAt).toLocaleTimeString()}</div>
                          <div>By: {item.scannedBy || "Auditor"}</div>
                          {item.discrepancyNotes && (
                            <div
                              className="text-amber-700 font-medium line-clamp-1"
                              title={item.discrepancyNotes}
                            >
                              {item.discrepancyNotes}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#737373] italic">Unscanned</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewDetails(item.asset)}
                        className="text-xs font-semibold text-[#5B0017] hover:text-[#881237] mr-2"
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
    </div>
  );
}
