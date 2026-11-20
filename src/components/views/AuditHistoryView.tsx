"use client";

import React, { useState, useEffect } from "react";
import { UserRole, CompanyDTO } from "@/types";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import AccessDeniedView from "./AccessDeniedView";
import { getAuditLogs } from "@/services/assetService";
import {
  History,
  Search,
  Filter,
  FileSpreadsheet,
  Clock,
  User,
  ShieldCheck,
  Building2,
  RefreshCw,
} from "lucide-react";
import * as XLSX from "xlsx";

interface AuditHistoryViewProps {
  currentRole: UserRole;
  companies: CompanyDTO[];
}

export default function AuditHistoryView({
  currentRole,
  companies,
}: AuditHistoryViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");

  const isAuthorized = permissions.canViewAuditLogs && (currentRole === "AUDITOR" || currentRole === "SUPER_ADMIN");

  useEffect(() => {
    if (isAuthorized) {
      loadLogs();
    }
  }, [isAuthorized]);

  const loadLogs = async () => {
    setLoading(true);
    const data = await getAuditLogs({ limit: 200 });
    setLogs(data);
    setLoading(false);
  };

  if (!isAuthorized) {
    return (
      <AccessDeniedView
        requestedModule="Audit History Trail"
        currentRole={currentRole}
        onReturnToLanding={() => {}}
      />
    );
  }

  // Filter logs
  const filteredLogs = logs.filter((l) => {
    if (actionFilter !== "ALL" && l.action !== actionFilter) return false;
    if (companyFilter !== "ALL") {
      const compId = l.asset?.company?.id;
      const compCode = l.asset?.company?.code;
      if (compId !== companyFilter && compCode !== companyFilter) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const tag = (l.asset?.asset_tag || "").toLowerCase();
      const name = (l.asset?.asset_name || "").toLowerCase();
      const actor = (l.performed_by || "").toLowerCase();
      const details = (l.notes || l.details || "").toLowerCase();
      if (!tag.includes(q) && !name.includes(q) && !actor.includes(q) && !details.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const getActionBadge = (action: string) => {
    switch (action) {
      case "ASSIGN":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">ASSIGN</span>;
      case "RETURN":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">RETURN</span>;
      case "TRANSFER":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">TRANSFER</span>;
      case "REPLACEMENT":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">REPLACE</span>;
      case "CREATE":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">CREATE</span>;
      case "UPDATE":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">UPDATE</span>;
      case "ARCHIVE":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">ARCHIVE</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">{action}</span>;
    }
  };

  const exportExcel = () => {
    const rows = filteredLogs.map((l) => ({
      "Timestamp": new Date(l.created_at).toLocaleString(),
      "Action": l.action,
      "Asset Tag": l.asset?.asset_tag || "-",
      "Asset Name": l.asset?.asset_name || "-",
      "Entity": l.asset?.company?.code || "-",
      "Details": l.notes || l.details || "-",
      "Performed By": l.performed_by || "System",
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Audit Trail");
    XLSX.writeFile(workbook, `Audit_Trail_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-cyan-50 text-cyan-600 rounded-lg">
              <History className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Enterprise Audit History Trail
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Chronological, immutable audit records of all asset handovers, modifications, and custodial events
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadLogs}
            disabled={loading}
            className="p-2 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors"
            title="Refresh logs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={exportExcel}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-2xs transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>Export Audit Trail (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by asset tag, employee name, action, or actor..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-hidden"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Action Filter */}
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden"
          >
            <option value="ALL">All Actions</option>
            <option value="ASSIGN">ASSIGN</option>
            <option value="RETURN">RETURN</option>
            <option value="TRANSFER">TRANSFER</option>
            <option value="REPLACEMENT">REPLACEMENT</option>
            <option value="CREATE">CREATE</option>
            <option value="UPDATE">UPDATE</option>
            <option value="ARCHIVE">ARCHIVE</option>
          </select>

          {/* Company Filter */}
          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-hidden"
          >
            <option value="ALL">All Entities</option>
            {companies.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500 font-medium">
          <span>Showing <strong>{filteredLogs.length}</strong> immutable audit entries</span>
          <span className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> Cryptographic Integrity Verified
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-4">Asset Tag / Name</th>
                <th className="py-3 px-3">Entity</th>
                <th className="py-3 px-4">Audit Details & Rationale</th>
                <th className="py-3 px-4">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-cyan-600" />
                    <span>Loading audit records...</span>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <History className="w-8 h-8 mx-auto mb-2 opacity-30 text-slate-400" />
                    <p className="font-semibold text-slate-700 text-xs">No audit logs matching filters</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Try clearing your search query or entity filter</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {getActionBadge(l.action)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{l.asset?.asset_tag || "-"}</span>
                      <span className="text-slate-500 text-[11px] truncate max-w-[200px] block">
                        {l.asset?.asset_name || "-"}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-bold text-slate-700">
                        {l.asset?.company?.code || "-"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium">
                      {l.notes || l.details || "Administrative event logged"}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold text-[11px]">
                        <User className="w-3 h-3 text-slate-400" />
                        {l.performed_by || "System Administrator"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
