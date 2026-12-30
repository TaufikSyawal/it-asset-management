"use client";

import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { UserRole, CompanyDTO, AssetDTO } from "@/shared/types";
import { ROLE_PERMISSIONS, ROLE_METADATA } from "@/shared/permissions";
import { Printer, Download } from "lucide-react";
import { EntityBadge, getEntityColor } from "@/frontend/components/ui/EntityBadge";
import { getCategoryColor } from "@/frontend/components/charts/ChartPrimitives";
import { sanitizeExcelRows, sortByEntityOrder } from "@/shared/format";

interface ReportsViewProps {
  stats: any;
  assets: AssetDTO[];
  currentRole: UserRole;
  companies: CompanyDTO[];
  selectedCompanyName: string;
}

export default function ReportsView({
  stats,
  assets,
  currentRole,
  companies,
  selectedCompanyName,
}: ReportsViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [printedAt, setPrintedAt] = useState("");

  useEffect(() => {
    setPrintedAt(
      new Date().toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  }, []);

  const formatCurrency = (val?: number | null) => {
    if (val === undefined || val === null) return "—";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const handlePrint = () => {
    setPrintedAt(
      new Date().toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    );
    setTimeout(() => window.print(), 50);
  };

  // Export full report to Excel (.xlsx)
  const handleExportExcel = () => {
    if (!permissions.canExportAssets) return;
    const wb = XLSX.utils.book_new();

    // Sheet 1: Executive KPI Summary
    const summaryData = [
      { Metric: "Scope", Value: selectedCompanyName },
      { Metric: "Total Registered Hardware", Value: stats?.total || 0 },
      { Metric: "Assets In Use (Deployed)", Value: stats?.inUse || 0 },
      { Metric: "Available in Storage Pool", Value: stats?.available || 0 },
      { Metric: "Under Maintenance / Diagnostics", Value: stats?.maintenance || 0 },
      { Metric: "Hardware Utilization Rate", Value: `${stats?.utilizationRate || 0}%` },
      { Metric: "Distinct Assets Requiring Attention", Value: stats?.requiringAttention || 0 },
      ...(permissions.canViewFinancials
        ? [
            { Metric: "Total Historical Acquisition Cost (IDR)", Value: stats?.totalPurchaseCost || 0 },
            { Metric: "Current Net Book Value (IDR)", Value: stats?.totalNetBookValue || 0 },
          ]
        : []),
    ];
    const wsSummary = XLSX.utils.json_to_sheet(sanitizeExcelRows(summaryData));
    XLSX.utils.book_append_sheet(wb, wsSummary, "Executive Summary");

    // Sheet 2: Category Allocation
    const categoryData = (stats?.byCategory || []).map((cat: any) => ({
      Category: cat.category,
      "Asset Count": cat.count,
      "Allocation Percentage": `${cat.percentage}%`,
    }));
    const wsCategory = XLSX.utils.json_to_sheet(sanitizeExcelRows(categoryData));
    XLSX.utils.book_append_sheet(wb, wsCategory, "Category Breakdown");

    // Sheet 3: Entity Breakdown
    const entityData = sortByEntityOrder(stats?.byCompany || []).map((comp: any) => ({
      Entity: comp.code,
      "Asset Count": comp.count,
      "Allocation Percentage": `${comp.percentage}%`,
    }));
    const wsEntity = XLSX.utils.json_to_sheet(sanitizeExcelRows(entityData));
    XLSX.utils.book_append_sheet(wb, wsEntity, "Entity Breakdown");

    // Sheet 4: Full Assets List
    const assetListData = assets.map((a) => ({
      "Asset Tag": a.assetTag,
      "Asset Name": a.assetName,
      Entity: a.company?.code || "",
      Category: a.category,
      Model: a.model,
      CPU: a.cpu,
      RAM: a.ram,
      "Serial Number": a.serialNumber || "Unrecorded",
      Status: a.status,
      Condition: a.physicalCondition,
      "Assigned Personnel": a.assignedEmployee?.name || "Unassigned",
      Location: a.location,
      ...(permissions.canViewFinancials
        ? {
            "Purchase Cost": a.purchaseCost || 0,
            "Net Book Value": a.netBookValue || 0,
          }
        : {}),
    }));
    const wsAssets = XLSX.utils.json_to_sheet(sanitizeExcelRows(assetListData));
    XLSX.utils.book_append_sheet(wb, wsAssets, "Inventory Detail");

    const dateStr = new Date().toISOString().split("T")[0];
    XLSX.writeFile(wb, `IT_Asset_Report_${dateStr}.xlsx`);
  };

  const capex = Number(stats?.totalPurchaseCost) || 0;
  const nbv = Number(stats?.totalNetBookValue) || 0;
  const accumulatedDepr = Math.max(0, capex - nbv);
  const retainedPct = capex > 0 ? ((nbv / capex) * 100).toFixed(1) : "0.0";

  const summarizeAssets = (groupAssets: AssetDTO[]) => {
    let inUse = 0;
    let available = 0;
    let maintenance = 0;
    let groupCapex = 0;
    let groupNbv = 0;

    for (const a of groupAssets) {
      if (a.status === "IN_USE") inUse += 1;
      else if (a.status === "AVAILABLE") available += 1;
      else if (a.status === "MAINTENANCE") maintenance += 1;
      groupCapex += Number(a.purchaseCost) || 0;
      groupNbv += Number(a.netBookValue) || 0;
    }

    return { inUse, available, maintenance, capex: groupCapex, nbv: groupNbv };
  };

  const sumTotals = <T extends { count: number; inUse: number; available: number; maintenance: number; capex: number; nbv: number }>(
    rows: T[]
  ) =>
    rows.reduce(
      (acc, row) => ({
        count: acc.count + row.count,
        inUse: acc.inUse + row.inUse,
        available: acc.available + row.available,
        maintenance: acc.maintenance + row.maintenance,
        capex: acc.capex + row.capex,
        nbv: acc.nbv + row.nbv,
      }),
      { count: 0, inUse: 0, available: 0, maintenance: 0, capex: 0, nbv: 0 }
    );

  const entityRows = sortByEntityOrder(stats?.byCompany || []).map((comp: any) => {
    const group = summarizeAssets(assets.filter((a) => a.company?.code === comp.code));
    return {
      code: comp.code as string,
      count: Number(comp.count) || 0,
      percentage: Number(comp.percentage) || 0,
      ...group,
    };
  });
  const entityTotals = sumTotals(entityRows);

  const categoryRows = (stats?.byCategory || []).map((cat: any) => {
    const group = summarizeAssets(assets.filter((a) => a.category === cat.category));
    return {
      category: cat.category as string,
      count: Number(cat.count) || 0,
      percentage: Number(cat.percentage) || 0,
      ...group,
    };
  });
  const categoryTotals = sumTotals(categoryRows);

  const columnCount = permissions.canViewFinancials ? 8 : 6;

  return (
    <>
    <div className="flex flex-col gap-5 print:hidden">
      {/* Top Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-[#525252]">
          Summary scope: <strong className="font-medium text-[#171717]">{selectedCompanyName}</strong>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="h-8 px-3 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-md text-[13px] font-medium text-[#171717] inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4 text-[#525252]" />
            <span>Print / PDF</span>
          </button>

          {permissions.canExportAssets && (
            <button
              type="button"
              onClick={handleExportExcel}
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export Excel (.xlsx)</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. Valuation Statement Card */}
      {permissions.canViewFinancials ? (
        <section className="bg-white rounded-lg border border-[#E5E5E5] p-5 flex flex-col gap-4 break-inside-avoid">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Capital expenditure &amp; net book value
            </h2>
            <p className="text-xs text-[#737373]">
              Straight-line &amp; reducing-balance depreciation · {selectedCompanyName}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#F0F0F0] border-t border-[#F0F0F0] pt-4">
            <div className="pb-3 md:pb-0 md:pr-5 flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#525252]">Total acquisition cost</span>
              <span className="text-2xl font-semibold font-mono font-num tabular-nums text-[#171717]">
                {formatCurrency(stats?.totalPurchaseCost)}
              </span>
            </div>

            <div className="py-3 md:py-0 md:px-5 flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#525252]">Current net book value</span>
              <span className="text-2xl font-semibold font-mono font-num tabular-nums text-[#097350]">
                {formatCurrency(stats?.totalNetBookValue)}
              </span>
            </div>

            <div className="pt-3 md:pt-0 md:pl-5 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#525252]">
                  Accumulated depreciation
                </span>
                {capex > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#F5F5F5] border border-[#E5E5E5] font-mono font-num tabular-nums text-xs text-[#525252]">
                    {retainedPct}% retained
                  </span>
                )}
              </div>
              <span className="text-2xl font-semibold font-mono font-num tabular-nums text-[#525252]">
                {stats?.totalPurchaseCost !== null && stats?.totalPurchaseCost !== undefined
                  ? formatCurrency(accumulatedDepr)
                  : "—"}
              </span>
            </div>
          </div>
        </section>
      ) : (
        <div className="bg-[#F5F5F5] p-5 rounded-lg border border-[#E5E5E5] text-center text-xs text-[#525252]">
          Financial valuation sections are restricted to Super Admin, Management, and Finance roles.
        </div>
      )}

      {/* 2. Full-Width Stacked Analytics Tables */}
      <div className="flex flex-col gap-5">
        {/* Card 1: Allocation by entity */}
        <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden break-inside-avoid">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-2">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Allocation by entity
            </h2>
            <span className="font-mono font-num tabular-nums text-xs text-[#737373]">
              {companies.length} operating entities
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Entity
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Total assets
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    In use
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Available
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Maintenance
                  </th>
                  {permissions.canViewFinancials && (
                    <>
                      <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                        CapEx
                      </th>
                      <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                        Net book value
                      </th>
                    </>
                  )}
                  <th className="py-2.5 pl-3 pr-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Share %
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {entityRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columnCount}
                      className="py-6 px-4 text-center text-xs text-[#737373]"
                    >
                      No entity allocation records available for this scope.
                    </td>
                  </tr>
                ) : (
                  entityRows.map((row: (typeof entityRows)[number]) => (
                    <tr key={row.code} className="hover:bg-[#F5F5F5]/60 transition-colors">
                      <td className="py-3 pl-4 pr-3 whitespace-nowrap">
                        <EntityBadge code={row.code} size="xs" />
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-sm font-semibold text-[#171717] whitespace-nowrap">
                        {row.count}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.inUse}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.available}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.maintenance}
                      </td>
                      {permissions.canViewFinancials && (
                        <>
                          <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#171717] whitespace-nowrap">
                            {formatCurrency(row.capex)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#097350] whitespace-nowrap">
                            {formatCurrency(row.nbv)}
                          </td>
                        </>
                      )}
                      <td className="py-3 pl-3 pr-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-20 h-1.5 rounded-full bg-[#F0F0F0] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, row.percentage)}%`,
                                backgroundColor: getEntityColor(row.code).primary,
                              }}
                            />
                          </div>
                          <span className="font-mono font-num tabular-nums text-xs text-[#171717] w-10 text-right">
                            {row.percentage}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {entityRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F5F5F5]/70 border-t border-[#E5E5E5]">
                    <td className="py-2.5 pl-4 pr-3 text-xs font-semibold text-[#171717] whitespace-nowrap">
                      Total
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-sm font-semibold text-[#171717] whitespace-nowrap">
                      {entityTotals.count}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {entityTotals.inUse}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {entityTotals.available}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {entityTotals.maintenance}
                    </td>
                    {permissions.canViewFinancials && (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                          {formatCurrency(entityTotals.capex)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#097350] whitespace-nowrap">
                          {formatCurrency(entityTotals.nbv)}
                        </td>
                      </>
                    )}
                    <td className="py-2.5 pl-3 pr-4 text-right font-mono font-num tabular-nums text-xs font-semibold text-[#171717] whitespace-nowrap">
                      {entityTotals.count > 0 ? "100%" : "0%"}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Card 2: Allocation by category */}
        <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden break-inside-avoid">
          <div className="px-5 py-4 border-b border-[#E5E5E5] flex items-center justify-between gap-2">
            <h2 className="text-[15px] leading-[22px] tracking-[-0.01em] font-semibold text-[#171717]">
              Allocation by category
            </h2>
            <span className="font-mono font-num tabular-nums text-xs text-[#737373]">
              {stats?.total || 0} assets
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                    Category
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Units
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    In use
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Available
                  </th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Maintenance
                  </th>
                  {permissions.canViewFinancials && (
                    <>
                      <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                        CapEx
                      </th>
                      <th className="py-2.5 px-3 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                        Net book value
                      </th>
                    </>
                  )}
                  <th className="py-2.5 pl-3 pr-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                    Share %
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {categoryRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columnCount}
                      className="py-6 px-4 text-center text-xs text-[#737373]"
                    >
                      No category allocation records available for this scope.
                    </td>
                  </tr>
                ) : (
                  categoryRows.map((row: (typeof categoryRows)[number]) => (
                    <tr key={row.category} className="hover:bg-[#F5F5F5]/60 transition-colors">
                      <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-[13px] text-[#171717] capitalize">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: getCategoryColor(row.category) }}
                          />
                          {row.category.toLowerCase().replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-sm font-semibold text-[#171717] whitespace-nowrap">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.inUse}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.available}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap">
                        {row.maintenance}
                      </td>
                      {permissions.canViewFinancials && (
                        <>
                          <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#171717] whitespace-nowrap">
                            {formatCurrency(row.capex)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] text-[#097350] whitespace-nowrap">
                            {formatCurrency(row.nbv)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 pl-3 pr-4 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-20 h-1.5 rounded-full bg-[#F0F0F0] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, row.percentage)}%`,
                                backgroundColor: getCategoryColor(row.category),
                              }}
                            />
                          </div>
                          <span className="font-mono font-num tabular-nums text-xs text-[#171717] w-10 text-right">
                            {row.percentage}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {categoryRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#F5F5F5]/70 border-t border-[#E5E5E5]">
                    <td className="py-2.5 pl-4 pr-3 text-xs font-semibold text-[#171717] whitespace-nowrap">
                      Total
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-sm font-semibold text-[#171717] whitespace-nowrap">
                      {categoryTotals.count}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {categoryTotals.inUse}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {categoryTotals.available}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                      {categoryTotals.maintenance}
                    </td>
                    {permissions.canViewFinancials && (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                          {formatCurrency(categoryTotals.capex)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-num tabular-nums text-[13px] font-semibold text-[#097350] whitespace-nowrap">
                          {formatCurrency(categoryTotals.nbv)}
                        </td>
                      </>
                    )}
                    <td className="py-2.5 pl-3 pr-4 text-right font-mono font-num tabular-nums text-xs font-semibold text-[#171717] whitespace-nowrap">
                      {categoryTotals.count > 0 ? "100%" : "0%"}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      </div>
    </div>

    {/* Dedicated Data-Only Multi-Page Print / PDF Document */}
    <article className="hidden print:block report-print-doc">
      {/* Document Header */}
      <header className="report-print-keep border-b-2 border-[#5B0017] pb-3 mb-4 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#171717] tracking-[-0.015em]">
            IT Asset Inventory &amp; Valuation Report
          </h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Scope: <strong className="font-semibold text-[#171717]">{selectedCompanyName}</strong>
          </p>
        </div>
        <div className="text-right text-[11px] text-[#525252] font-mono font-num tabular-nums">
          <p>Generated: {printedAt || "—"}</p>
          <p className="font-sans">
            Role: <strong className="font-medium text-[#171717]">{ROLE_METADATA[currentRole]?.label || currentRole}</strong>
          </p>
        </div>
      </header>

      {/* Executive Summary KPI Strip */}
      <section className="report-print-keep mb-4">
        <h2 className="report-print-heading text-xs font-semibold text-[#171717] mb-1.5">
          Executive summary
        </h2>
        <dl className="report-print-kpi-grid grid grid-cols-6 border-t border-l border-[#D4D4D4]">
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">Total hardware</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.total || 0}
            </dd>
          </div>
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">In use</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.inUse || 0}
            </dd>
          </div>
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">Available</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.available || 0}
            </dd>
          </div>
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">Maintenance</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.maintenance || 0}
            </dd>
          </div>
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">Utilization</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.utilizationRate || 0}%
            </dd>
          </div>
          <div className="px-2.5 py-2 border-r border-b border-[#D4D4D4]">
            <dt className="text-[10px] text-[#525252]">Attention</dt>
            <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
              {stats?.requiringAttention || 0}
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 1: Financial Valuation (if permitted) */}
      {permissions.canViewFinancials && (
        <section className="report-print-keep mb-4">
          <h2 className="report-print-heading text-xs font-semibold text-[#171717] mb-1.5">
            Capital expenditure &amp; net book value
          </h2>
          <dl className="report-print-finance-grid grid grid-cols-3 border-t border-l border-[#D4D4D4]">
            <div className="px-3 py-2 border-r border-b border-[#D4D4D4]">
              <dt className="text-[10px] text-[#525252]">Total acquisition cost (CapEx)</dt>
              <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#171717] mt-0.5">
                {formatCurrency(stats?.totalPurchaseCost)}
              </dd>
            </div>
            <div className="px-3 py-2 border-r border-b border-[#D4D4D4]">
              <dt className="text-[10px] text-[#525252]">Current net book value</dt>
              <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#097350] mt-0.5">
                {formatCurrency(stats?.totalNetBookValue)}
              </dd>
            </div>
            <div className="px-3 py-2 border-r border-b border-[#D4D4D4]">
              <dt className="text-[10px] text-[#525252]">
                Accumulated depreciation ({retainedPct}% retained)
              </dt>
              <dd className="text-sm font-semibold font-mono font-num tabular-nums text-[#525252] mt-0.5">
                {stats?.totalPurchaseCost !== null && stats?.totalPurchaseCost !== undefined
                  ? formatCurrency(accumulatedDepr)
                  : "—"}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Section 2: Allocation by Entity */}
      <section className="report-print-keep mb-4">
        <h2 className="report-print-heading text-xs font-semibold text-[#171717] mb-1.5">
          Allocation by entity
        </h2>
        <table className="report-print-table border border-[#D4D4D4]">
          <colgroup>
            {permissions.canViewFinancials ? (
              <>
                <col style={{ width: "13%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "9%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "10%" }} />
              </>
            ) : (
              <>
                <col style={{ width: "26%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "14%" }} />
              </>
            )}
          </colgroup>
          <thead>
            <tr className="bg-[#F5F5F5] border-b border-[#D4D4D4]">
              <th className="text-left font-semibold text-[#171717]">Entity</th>
              <th className="text-right font-semibold text-[#171717]">Total</th>
              <th className="text-right font-semibold text-[#171717]">In use</th>
              <th className="text-right font-semibold text-[#171717]">Available</th>
              <th className="text-right font-semibold text-[#171717]">Maint.</th>
              {permissions.canViewFinancials && (
                <>
                  <th className="text-right font-semibold text-[#171717]">CapEx</th>
                  <th className="text-right font-semibold text-[#171717]">Net book value</th>
                </>
              )}
              <th className="text-right font-semibold text-[#171717]">Share %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5E5]">
            {entityRows.map((row: (typeof entityRows)[number]) => (
              <tr key={row.code}>
                <td className="font-semibold text-[#171717]">{row.code}</td>
                <td className="text-right font-mono font-num tabular-nums font-semibold">{row.count}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.inUse}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.available}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.maintenance}</td>
                {permissions.canViewFinancials && (
                  <>
                    <td className="text-right font-mono font-num tabular-nums">{formatCurrency(row.capex)}</td>
                    <td className="text-right font-mono font-num tabular-nums text-[#097350]">{formatCurrency(row.nbv)}</td>
                  </>
                )}
                <td className="text-right font-mono font-num tabular-nums">{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
          {entityRows.length > 0 && (
            <tfoot>
              <tr className="bg-[#F5F5F5] border-t border-[#D4D4D4] font-semibold">
                <td>Total</td>
                <td className="text-right font-mono font-num tabular-nums">{entityTotals.count}</td>
                <td className="text-right font-mono font-num tabular-nums">{entityTotals.inUse}</td>
                <td className="text-right font-mono font-num tabular-nums">{entityTotals.available}</td>
                <td className="text-right font-mono font-num tabular-nums">{entityTotals.maintenance}</td>
                {permissions.canViewFinancials && (
                  <>
                    <td className="text-right font-mono font-num tabular-nums">{formatCurrency(entityTotals.capex)}</td>
                    <td className="text-right font-mono font-num tabular-nums text-[#097350]">{formatCurrency(entityTotals.nbv)}</td>
                  </>
                )}
                <td className="text-right font-mono font-num tabular-nums">
                  {entityTotals.count > 0 ? "100%" : "0%"}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </section>

      {/* Section 3: Allocation by Category */}
      <section className="report-print-keep mb-4">
        <h2 className="report-print-heading text-xs font-semibold text-[#171717] mb-1.5">
          Allocation by category
        </h2>
        <table className="report-print-table border border-[#D4D4D4]">
          <colgroup>
            {permissions.canViewFinancials ? (
              <>
                <col style={{ width: "13%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "9%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "22%" }} />
                <col style={{ width: "10%" }} />
              </>
            ) : (
              <>
                <col style={{ width: "26%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "14%" }} />
              </>
            )}
          </colgroup>
          <thead>
            <tr className="bg-[#F5F5F5] border-b border-[#D4D4D4]">
              <th className="text-left font-semibold text-[#171717]">Category</th>
              <th className="text-right font-semibold text-[#171717]">Units</th>
              <th className="text-right font-semibold text-[#171717]">In use</th>
              <th className="text-right font-semibold text-[#171717]">Available</th>
              <th className="text-right font-semibold text-[#171717]">Maint.</th>
              {permissions.canViewFinancials && (
                <>
                  <th className="text-right font-semibold text-[#171717]">CapEx</th>
                  <th className="text-right font-semibold text-[#171717]">Net book value</th>
                </>
              )}
              <th className="text-right font-semibold text-[#171717]">Share %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5E5]">
            {categoryRows.map((row: (typeof categoryRows)[number]) => (
              <tr key={row.category}>
                <td className="capitalize text-[#171717]">
                  {row.category.toLowerCase().replace(/_/g, " ")}
                </td>
                <td className="text-right font-mono font-num tabular-nums font-semibold">{row.count}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.inUse}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.available}</td>
                <td className="text-right font-mono font-num tabular-nums text-[#525252]">{row.maintenance}</td>
                {permissions.canViewFinancials && (
                  <>
                    <td className="text-right font-mono font-num tabular-nums">{formatCurrency(row.capex)}</td>
                    <td className="text-right font-mono font-num tabular-nums text-[#097350]">{formatCurrency(row.nbv)}</td>
                  </>
                )}
                <td className="text-right font-mono font-num tabular-nums">{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
          {categoryRows.length > 0 && (
            <tfoot>
              <tr className="bg-[#F5F5F5] border-t border-[#D4D4D4] font-semibold">
                <td>Total</td>
                <td className="text-right font-mono font-num tabular-nums">{categoryTotals.count}</td>
                <td className="text-right font-mono font-num tabular-nums">{categoryTotals.inUse}</td>
                <td className="text-right font-mono font-num tabular-nums">{categoryTotals.available}</td>
                <td className="text-right font-mono font-num tabular-nums">{categoryTotals.maintenance}</td>
                {permissions.canViewFinancials && (
                  <>
                    <td className="text-right font-mono font-num tabular-nums">{formatCurrency(categoryTotals.capex)}</td>
                    <td className="text-right font-mono font-num tabular-nums text-[#097350]">{formatCurrency(categoryTotals.nbv)}</td>
                  </>
                )}
                <td className="text-right font-mono font-num tabular-nums">
                  {categoryTotals.count > 0 ? "100%" : "0%"}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </section>

      {/* Section 4: Detailed Asset Inventory Register (flows naturally across Page 2, 3, 4... with repeating headers) */}
      {permissions.canViewAssets && assets.length > 0 && (
        <section className="mt-5">
          <h2 className="report-print-heading text-xs font-semibold text-[#171717] mb-1.5">
            Asset inventory register ({assets.length} records)
          </h2>
          <table className="report-print-table border border-[#D4D4D4]">
            <colgroup>
              {permissions.canViewFinancials ? (
                <>
                  <col style={{ width: "4%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "16%" }} />
                  <col style={{ width: "6%" }} />
                  <col style={{ width: "9%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "10%" }} />
                  <col style={{ width: "10%" }} />
                </>
              ) : (
                <>
                  <col style={{ width: "5%" }} />
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "7%" }} />
                  <col style={{ width: "11%" }} />
                  <col style={{ width: "14%" }} />
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "17%" }} />
                </>
              )}
            </colgroup>
            <thead>
              <tr className="bg-[#F5F5F5] border-b border-[#D4D4D4]">
                <th className="text-right font-semibold text-[#171717]">#</th>
                <th className="text-left font-semibold text-[#171717]">Asset tag</th>
                <th className="text-left font-semibold text-[#171717]">Device &amp; model</th>
                <th className="text-left font-semibold text-[#171717]">Entity</th>
                <th className="text-left font-semibold text-[#171717]">Category</th>
                <th className="text-left font-semibold text-[#171717]">Serial no.</th>
                <th className="text-left font-semibold text-[#171717]">Status / cond.</th>
                <th className="text-left font-semibold text-[#171717]">Custodian / location</th>
                {permissions.canViewFinancials && (
                  <>
                    <th className="text-right font-semibold text-[#171717]">CapEx</th>
                    <th className="text-right font-semibold text-[#171717]">Net book value</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {assets.map((a, idx) => (
                <tr key={a.id}>
                  <td className="text-right font-mono font-num tabular-nums text-[#737373]">
                    {idx + 1}
                  </td>
                  <td className="font-mono font-num tabular-nums font-semibold text-[#171717]">
                    {a.assetTag}
                  </td>
                  <td className="break-words">
                    <div className="font-medium text-[#171717]">{a.assetName}</div>
                    {a.model && <div className="text-[#525252]">{a.model}</div>}
                  </td>
                  <td className="font-medium text-[#171717]">
                    {a.company?.code || "—"}
                  </td>
                  <td className="capitalize text-[#525252]">
                    {a.category.toLowerCase().replace(/_/g, " ")}
                  </td>
                  <td className="font-mono font-num tabular-nums text-[#525252] break-all">
                    {a.serialNumber || "—"}
                  </td>
                  <td>
                    <div className="font-medium text-[#171717] capitalize">
                      {a.status.toLowerCase().replace(/_/g, " ")}
                    </div>
                    <div className="text-[#525252] capitalize">
                      {a.physicalCondition.toLowerCase()}
                    </div>
                  </td>
                  <td className="break-words">
                    <div className="text-[#171717]">
                      {a.assignedEmployee?.name || "Unassigned"}
                    </div>
                    <div className="text-[#525252]">{a.location || "—"}</div>
                  </td>
                  {permissions.canViewFinancials && (
                    <>
                      <td className="text-right font-mono font-num tabular-nums">
                        {formatCurrency(a.purchaseCost)}
                      </td>
                      <td className="text-right font-mono font-num tabular-nums text-[#097350]">
                        {formatCurrency(a.netBookValue)}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Document Footer */}
      <footer className="report-print-keep mt-5 pt-2 border-t border-[#D4D4D4] flex items-center justify-between text-[10px] text-[#737373]">
        <span>
          {permissions.canViewAssets
            ? `${assets.length} asset record(s) included · Scope: ${selectedCompanyName}`
            : `Summary scope: ${selectedCompanyName}`}
        </span>
        <span>End of report · Enterprise IT Asset Management</span>
      </footer>
    </article>
    </>
  );
}
