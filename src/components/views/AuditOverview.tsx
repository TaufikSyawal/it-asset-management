"use client";

import React from "react";
import { UserRole, AssetDTO, CompanyDTO, DashboardStats } from "@/types";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import AccessDeniedView from "./AccessDeniedView";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  FileCheck,
  Building2,
  Clock,
  History,
  Layers,
  Search,
} from "lucide-react";

interface AuditOverviewProps {
  assets: AssetDTO[];
  stats: DashboardStats | any;
  currentRole: UserRole;
  companies: CompanyDTO[];
  onNavigateToStockOpname: () => void;
  onNavigateToAuditHistory?: () => void;
}

export default function AuditOverview({
  assets,
  stats,
  currentRole,
  companies,
  onNavigateToStockOpname,
  onNavigateToAuditHistory,
}: AuditOverviewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];

  if (!permissions.canViewAuditLogs && currentRole !== "AUDITOR" && currentRole !== "SUPER_ADMIN" && currentRole !== "MANAGEMENT") {
    return (
      <AccessDeniedView
        requestedModule="Audit & Compliance Overview"
        currentRole={currentRole}
        onReturnToLanding={() => {}}
      />
    );
  }

  const totalAssets = assets.length || stats?.totalAssets || 0;
  const missingSerials = assets.filter((a) => !a.serialNumber).length;
  const duplicateTags = assets.filter((a) => a.isDuplicateTag).length;
  const inMaintenance = assets.filter((a) => a.status === "MAINTENANCE").length;
  const missingOrDisposed = assets.filter((a) => a.status === "MISSING" || a.status === "DISPOSED").length;

  // Estimated physical audit compliance rate based on clean data integrity
  const integrityScore = totalAssets > 0
    ? Math.max(0, Math.round(((totalAssets - (missingSerials + duplicateTags * 2)) / totalAssets) * 100))
    : 100;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-cyan-50 text-cyan-600 rounded-lg">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Audit & Compliance Overview
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Physical stock verification, custody integrity, discrepancy logs, and audit trails
          </p>
        </div>

        <div className="flex items-center gap-2">
          {permissions.canManageStockOpname && (
            <button
              onClick={onNavigateToStockOpname}
              className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-cyan-500/20 transition-all"
            >
              <QrCode className="w-4 h-4" />
              <span>Launch Stock Opname</span>
            </button>
          )}

          {onNavigateToAuditHistory && (
            <button
              onClick={onNavigateToAuditHistory}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-2xs transition-all"
            >
              <History className="w-4 h-4 text-slate-500" />
              <span>Full Audit Trail</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Compliance Score */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Audit Integrity Score
            </span>
            <span className="p-2 bg-cyan-50 text-cyan-600 rounded-xl">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {integrityScore}%
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Based on serial number completeness & unique tags
          </p>
        </div>

        {/* Total Physical Assets */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Auditable Assets
            </span>
            <span className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {totalAssets}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Active in GMD, GMC, TEL, and RCI
          </p>
        </div>

        {/* Missing Serials */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Unrecorded Serial Numbers
            </span>
            <span className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-amber-600 tracking-tight">
            {missingSerials}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            Requires barcode physical scanning
          </p>
        </div>

        {/* Discrepancies / Attention */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Flagged Discrepancies
            </span>
            <span className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-rose-600 tracking-tight">
            {duplicateTags + inMaintenance + missingOrDisposed}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">
            {inMaintenance} in repair, {duplicateTags} duplicate tag(s)
          </p>
        </div>
      </div>

      {/* Entity Audit Compliance Grid */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Entity Audit Status & Verification
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Multi-entity physical stock status across GMD, GMC, TEL, and RCI
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            {companies.length} Operating Entities
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {companies.map((comp) => {
            const compAssets = assets.filter((a) => a.companyId === comp.id || a.company?.id === comp.id);
            const compMissingSerials = compAssets.filter((a) => !a.serialNumber).length;
            const compScore = compAssets.length > 0
              ? Math.round(((compAssets.length - compMissingSerials) / compAssets.length) * 100)
              : 100;

            return (
              <div
                key={comp.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded text-xs font-bold text-slate-800">
                    {comp.code}
                  </span>
                  <span className="text-xs font-semibold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-100">
                    {compScore}% Verified
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-800 truncate">{comp.name}</p>
                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Assets:</span>
                    <span className="font-semibold text-slate-800">{compAssets.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Unrecorded S/N:</span>
                    <span className={compMissingSerials > 0 ? "font-bold text-amber-600" : "text-slate-700"}>
                      {compMissingSerials}
                    </span>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-cyan-500 h-1.5 rounded-full"
                      style={{ width: `${compScore}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Audit Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center mb-3">
              <QrCode className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 mb-1">Physical QR Verification</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Use mobile camera scanner or hardware USB barcode gun to scan QR labels on devices.
            </p>
          </div>
          {permissions.canManageStockOpname && (
            <button
              onClick={onNavigateToStockOpname}
              className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition-colors"
            >
              <span>Open Scanner Bench</span>
              <span>→</span>
            </button>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
              <FileCheck className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 mb-1">Stock Opname Reconciliation</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Reconcile physical inventory counts against system database records and flag missing hardware.
            </p>
          </div>
          {permissions.canManageStockOpname && (
            <button
              onClick={onNavigateToStockOpname}
              className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition-colors"
            >
              <span>View Sessions</span>
              <span>→</span>
            </button>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3">
              <History className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-sm text-slate-900 mb-1">Immutable Audit Trail</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Cryptographically signed chronological logs of all asset handovers, edits, and status changes.
            </p>
          </div>
          {onNavigateToAuditHistory && (
            <button
              onClick={onNavigateToAuditHistory}
              className="mt-4 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition-colors"
            >
              <span>Inspect Audit Logs</span>
              <span>→</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

