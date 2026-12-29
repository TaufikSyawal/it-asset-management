"use client";

import React, { useState } from "react";
import { Search } from "lucide-react";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { CompanyDTO } from "@/shared/types";

interface AssignmentsViewProps {
  stats: any;
  companies?: CompanyDTO[];
  onViewAssetDetails: (assetId: string) => void;
}

const ACTION_TABS = [
  { value: "ALL", label: "All" },
  { value: "ASSIGN", label: "Assign" },
  { value: "TRANSFER", label: "Transfer" },
  { value: "RETURN", label: "Return" },
  { value: "REPLACEMENT", label: "Replacement" },
] as const;

const ACTION_BADGE_STYLES: Record<string, { style: string; label: string }> = {
  ASSIGN: { style: "bg-[#EEF2FC] text-[#3C61BE]", label: "Assign" },
  TRANSFER: { style: "bg-[#F5E9EC] text-[#5A0A1B]", label: "Transfer" },
  RETURN: { style: "bg-[#EBF9F4] text-[#097350]", label: "Return" },
  REPLACEMENT: { style: "bg-[#FEF3C7] text-[#92400E]", label: "Replacement" },
};

export default function AssignmentsView({
  stats,
  companies = [],
  onViewAssetDetails,
}: AssignmentsViewProps) {
  const [filterType, setFilterType] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const rawList: any[] = stats?.recentAssignments || [];

  const assignCount = rawList.filter((i) => i.actionType === "ASSIGN").length;
  const transferCount = rawList.filter((i) => i.actionType === "TRANSFER").length;
  const returnCount = rawList.filter((i) => i.actionType === "RETURN").length;
  const replacementCount = rawList.filter((i) => i.actionType === "REPLACEMENT").length;

  const filteredList = rawList.filter((item) => {
    if (filterType !== "ALL" && item.actionType !== filterType) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    const compCode =
      item.asset?.company?.code ||
      (item.asset?.companyId && companies.find((c) => c.id === item.asset?.companyId)?.code) ||
      "";

    return (
      (item.asset?.assetTag && item.asset.assetTag.toLowerCase().includes(q)) ||
      (item.asset?.assetName && item.asset.assetName.toLowerCase().includes(q)) ||
      (item.employee?.name && item.employee.name.toLowerCase().includes(q)) ||
      (item.handoverDocRef && item.handoverDocRef.toLowerCase().includes(q)) ||
      compCode.toLowerCase().includes(q)
    );
  });

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("id-ID", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCondition = (cond?: string) => {
    if (!cond) return "—";
    return cond.charAt(0).toUpperCase() + cond.slice(1).toLowerCase();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Unified 4-Tile Action Summary Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Assignments</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#3C61BE]">
            {assignCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Transfers</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#5B0017]">
            {transferCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Returns to pool</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#097350]">
            {returnCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Replacements</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#B45309]">
            {replacementCount}
          </dd>
        </div>
      </dl>

      {/* 2. Handover & Custody Log Card */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden flex flex-col">
        {/* Card Header & Toolbar */}
        <div className="p-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center p-0.5 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5 flex-wrap"
            role="tablist"
            aria-label="Filter by handover action"
          >
            {ACTION_TABS.map((tab) => {
              const active = filterType === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterType(tab.value)}
                  className={`h-7 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#F5E9EC] text-[#5B0017]"
                      : "text-[#525252] hover:text-[#171717]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-[280px]">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset tag, employee, or BAST ref..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
            />
          </div>
        </div>

        {/* Custody Timeline Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                <th className="py-2.5 pl-3.5 pr-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Action
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Asset
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Entity
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Custodian
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Handover ref (BAST)
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Condition
                </th>
                <th className="py-2.5 px-2.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Timestamp
                </th>
                <th className="py-2.5 pl-2.5 pr-3.5 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#737373] text-xs">
                    No assignment or transfer records found matching the filter.
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => {
                  const badge = ACTION_BADGE_STYLES[item.actionType] || {
                    style: "bg-[#F5F5F5] text-[#525252]",
                    label: item.actionType,
                  };
                  const entityCode =
                    item.asset?.company?.code ||
                    (item.asset?.companyId &&
                      companies.find((c) => c.id === item.asset?.companyId)?.code) ||
                    null;

                  return (
                    <tr key={item.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                      <td className="py-3 pl-3.5 pr-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => item.asset?.id && onViewAssetDetails(item.asset.id)}
                          className="font-mono font-num tabular-nums text-xs font-semibold text-[#171717] hover:text-[#5B0017] transition-colors block text-left"
                        >
                          {item.asset?.assetTag || "—"}
                        </button>
                        <span className="text-[11px] text-[#737373] block truncate max-w-[170px] 2xl:max-w-[250px]">
                          {item.asset?.assetName || "—"}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <EntityBadge code={entityCode} size="xs" />
                      </td>
                      <td className="py-3 px-2.5 max-w-[140px] 2xl:max-w-[200px]">
                        {item.employee ? (
                          <div>
                            <span className="text-xs font-medium text-[#171717] block truncate">
                              {item.employee.name}
                            </span>
                            <span className="text-[11px] font-mono font-num text-[#737373] block truncate">
                              {item.employee.employeeId}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#525252] italic">
                            Storage pool (returned)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2.5 font-mono font-num tabular-nums text-xs text-[#171717] whitespace-nowrap">
                        {item.handoverDocRef || "—"}
                      </td>
                      <td className="py-3 px-2.5 whitespace-nowrap">
                        <span
                          className={`text-xs ${
                            item.conditionAtAction === "POOR" ||
                            item.conditionAtAction === "DAMAGED"
                              ? "text-[#E51227] font-medium"
                              : "text-[#171717]"
                          }`}
                        >
                          {formatCondition(item.conditionAtAction)}
                        </span>
                      </td>
                      <td className="py-3 px-2.5 font-mono font-num tabular-nums text-xs text-[#525252] whitespace-nowrap">
                        {formatDate(item.assignedAt)}
                      </td>
                      <td className="py-3 pl-2.5 pr-3.5 text-xs text-[#525252] max-w-[160px] xl:max-w-[240px] 2xl:max-w-[340px] truncate">
                        {item.notes || "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
