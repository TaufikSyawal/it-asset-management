"use client";

import { calculateDepreciation } from "@/lib/depreciation";
import React, { useState } from "react";
import { UserRole, AssetDTO, CompanyDTO, DashboardStats } from "@/types";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import AccessDeniedView from "./AccessDeniedView";
import {
  DollarSign,
  TrendingDown,
  Building2,
  FileSpreadsheet,
  PieChart,
  Calendar,
  Layers,
  ArrowUpRight,
  ShieldCheck,
  Package,
} from "lucide-react";
import * as XLSX from "xlsx";

interface FinancialOverviewProps {
  assets: AssetDTO[];
  stats: DashboardStats | any;
  currentRole: UserRole;
  companies: CompanyDTO[];
  selectedCompanyName?: string;
  onNavigateToInventory?: () => void;
}

export default function FinancialOverview({
  assets,
  stats,
  currentRole,
  companies,
  selectedCompanyName = "All Entities",
  onNavigateToInventory,
}: FinancialOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [selectedEntity, setSelectedEntity] = useState<string>("ALL");

  if (!permissions.canViewFinancials) {
    return (
      <AccessDeniedView
        requestedModule="Financial Overview"
        currentRole={currentRole}
        onReturnToLanding={() => {}}
      />
    );
  }

  // Filter assets by entity if filtered locally
  const filteredAssets = assets.filter((a) => {
    if (selectedEntity === "ALL") return true;
    return a.companyId === selectedEntity || a.company?.id === selectedEntity;
  });

  // Calculate actual aggregates from assets
  const totalPurchaseCost = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.purchaseCost) || 0),
    0
  );
  const totalNetBookValue = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.netBookValue) || 0),
    0
  );
  const totalDepreciation = filteredAssets.reduce(
    (sum, a) => sum + (Number(a.accumulatedDepreciation) || 0),
    0
  );
  const monthlyDepreciation = filteredAssets.reduce((sum, a) => {
    const depreciation = calculateDepreciation(a.purchaseCost, a.purchaseDate, a.usefulLifeMonths);
    return sum + (depreciation?.monthlyDepreciation || 0);
  }, 0);

  const formatCurrency = (val?: number | null) => {
    if (val === undefined || val === null) return "Rp 0";
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  // Group by company entity
  const companyValuations = companies.map((c) => {
    const compAssets = assets.filter(
      (a) => a.companyId === c.id || a.company?.id === c.id || a.company?.code === c.code
    );
    const cost = compAssets.reduce((sum, a) => sum + (Number(a.purchaseCost) || 0), 0);
    const nbv = compAssets.reduce((sum, a) => sum + (Number(a.netBookValue) || 0), 0);
    return {
      id: c.id,
      code: c.code,
      name: c.name,
      count: compAssets.length,
      cost,
      nbv,
      percentage: totalPurchaseCost > 0 ? Math.round((cost / totalPurchaseCost) * 100) : 0,
    };
  });

  // Export financial ledger
  const exportFinancialLedger = () => {
    const rows = filteredAssets.map((a) => ({
      "Asset Tag": a.assetTag,
      "Asset Name": a.assetName,
      "Entity": a.company?.code || "-",
      "Category": a.category,
      "Model": a.model,
      "Serial Number": a.serialNumber || "-",
      "Status": a.status,
      "Purchase Date": a.purchaseDate || "-",
      "Purchase Cost (IDR)": a.purchaseCost || 0,
      "Useful Life (Months)": a.usefulLifeMonths || 36,
      "Depreciation Method": a.depreciationMethod || "STRAIGHT_LINE",
      "Accumulated Depreciation (IDR)": a.accumulatedDepreciation || 0,
      "Net Book Value (IDR)": a.netBookValue || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Financial Ledger");
    const filename = `IT_Asset_Financial_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <DollarSign className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Enterprise Financial Workspace
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Capital asset valuation, net book value schedules, and monthly straight-line depreciation
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Entity Filter */}
          <select
            value={selectedEntity}
            onChange={(e) => setSelectedEntity(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">All Entities ({companies.length})</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>

          {/* Export Ledger Button */}
          {permissions.canExportAssets && (
            <button
              onClick={exportFinancialLedger}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-emerald-500/20 transition-all shrink-0"
              title="Download detailed Excel financial schedule"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Ledger (.xlsx)</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Acquisition Cost */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Acquisition Cost
            </span>
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {formatCurrency(totalPurchaseCost)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Across {filteredAssets.length} recorded hardware assets
          </p>
        </div>

        {/* Net Book Value (NBV) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Current Net Book Value
            </span>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {formatCurrency(totalNetBookValue)}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[11px] text-slate-500 font-medium">
              {totalPurchaseCost > 0
                ? `${Math.round((totalNetBookValue / totalPurchaseCost) * 100)}% residual value`
                : "Active hardware pool"}
            </span>
          </div>
        </div>

        {/* Accumulated Depreciation */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Accumulated Depreciation
            </span>
            <span className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {formatCurrency(totalDepreciation)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Straight-line asset write-down
          </p>
        </div>

        {/* Monthly Run Rate */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Est. Monthly Depreciation
            </span>
            <span className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {formatCurrency(monthlyDepreciation)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Expected monthly amortization run
          </p>
        </div>
      </div>

      {/* Multi-Entity Valuation Breakdown */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Entity Capital Allocation Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Acquisition and residual book value comparison across GMD, GMC, TEL, and RCI
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            {companies.length} Operating Entities
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          {companyValuations.map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800">
                  {c.code}
                </span>
                <span className="text-xs text-slate-500 font-medium">{c.count} Assets</span>
              </div>
              <p className="text-xs font-semibold text-slate-700 truncate">{c.name}</p>
              <div className="mt-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Capex:</span>
                  <span className="font-bold text-slate-900">{formatCurrency(c.cost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">NBV:</span>
                  <span className="font-semibold text-emerald-700">{formatCurrency(c.nbv)}</span>
                </div>
              </div>
              <div className="mt-3">
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-1.5 rounded-full"
                    style={{ width: `${Math.min(100, c.percentage)}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block text-right font-medium">
                  {c.percentage}% of corporate capex
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Financial Assets Schedule Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Asset Depreciation Schedule</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hardware valuation, purchase date, useful life, and net book value
            </p>
          </div>
          {onNavigateToInventory && (
            <button
              onClick={onNavigateToInventory}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
            >
              View Full Inventory →
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Asset Tag / Name</th>
                <th className="py-3 px-3">Entity</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Purchase Date</th>
                <th className="py-3 px-4 text-right">Purchase Cost</th>
                <th className="py-3 px-3 text-center">Useful Life</th>
                <th className="py-3 px-4 text-right">Accum. Depr.</th>
                <th className="py-3 px-4 text-right">Net Book Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAssets.slice(0, 10).map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-900 block">{a.assetTag}</span>
                    <span className="text-slate-500 text-[11px] truncate max-w-[200px] block">
                      {a.assetName}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700">
                      {a.company?.code || "-"}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-600 font-medium">{a.category}</td>
                  <td className="py-3 px-3 text-slate-500">
                    {a.purchaseDate ? new Date(a.purchaseDate).toLocaleDateString() : "-"}
                  </td>
                  <td className="py-3 px-4 text-right font-medium text-slate-900 font-mono">
                    {formatCurrency(a.purchaseCost)}
                  </td>
                  <td className="py-3 px-3 text-center text-slate-600 font-medium">
                    {a.usefulLifeMonths ? `${a.usefulLifeMonths} mo` : "36 mo"}
                  </td>
                  <td className="py-3 px-4 text-right text-amber-700 font-mono">
                    {formatCurrency(a.accumulatedDepreciation)}
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-emerald-700 font-mono">
                    {formatCurrency(a.netBookValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
