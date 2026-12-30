"use client";

import React, { useState, useEffect } from "react";
import { UserRole, CompanyDTO } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import AccessDeniedView from "./AccessDeniedView";
import { getAuditLogs } from "@/frontend/services/assetService";
import { History, Search, FileSpreadsheet, RefreshCw } from "lucide-react";
import * as XLSX from "xlsx";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { sanitizeExcelRows } from "@/shared/format";

interface AuditHistoryViewProps {
  currentRole: UserRole;
  companies: CompanyDTO[];
  onReturnToLanding?: () => void;
}

function getActionBadge(action: string) {
  const upper = action.toUpperCase();
  if (upper === "ASSIGN") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#EEF2FC] text-[#3C61BE]">
        Assign
      </span>
    );
  }
  if (upper === "RETURN") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#EBF9F4] text-[#097350]">
        Return
      </span>
    );
  }
  if (upper === "TRANSFER") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F5E9EC] text-[#5A0A1B]">
        Transfer
      </span>
    );
  }
  if (upper === "REPLACEMENT" || upper === "MAINTENANCE") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#92400E]">
        {upper === "MAINTENANCE" ? "Maintenance" : "Replacement"}
      </span>
    );
  }
  if (upper === "CREATE" || upper === "CREATED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#EBF9F4] text-[#097350]">
        Create
      </span>
    );
  }
  if (upper === "ARCHIVE" || upper === "ARCHIVED") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#FFEDEB] text-[#930012]">
        Archive
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[#F5F5F5] border border-[#E5E5E5] text-[#525252]">
      {upper === "UPDATE" || upper === "UPDATED" ? "Update" : action}
    </span>
  );
}

export default function AuditHistoryView({
  currentRole,
  companies,
  onReturnToLanding,
}: AuditHistoryViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");

  const isAuthorized =
    permissions.canViewAuditLogs &&
    (currentRole === "AUDITOR" || currentRole === "SUPER_ADMIN");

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
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  const filteredLogs = logs.filter((l) => {
    if (actionFilter !== "ALL") {
      const act = (l.action || "").toUpperCase();
      if (act !== actionFilter && !act.startsWith(actionFilter)) return false;
    }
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

  const exportExcel = () => {
    if (!permissions.canExportAssets) return;
    const rows = filteredLogs.map((l) => ({
      Timestamp: new Date(l.created_at).toLocaleString(),
      Action: l.action,
      "Asset Tag": l.asset?.asset_tag || "-",
      "Asset Name": l.asset?.asset_name || "-",
      Entity: l.asset?.company?.code || "-",
      Details: l.notes || l.details || "-",
      "Performed By": l.performed_by || "System",
    }));

    const worksheet = XLSX.utils.json_to_sheet(sanitizeExcelRows(rows));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Audit Trail");
    XLSX.writeFile(workbook, `Audit_Trail_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const formatTimestamp = (ts: string) =>
    new Date(ts).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="flex flex-col gap-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          title="Refresh logs"
          aria-label="Refresh audit trail"
          className="inline-flex items-center justify-center w-8 h-8 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] rounded-md text-[#525252] transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>

        {permissions.canExportAssets && (
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export audit trail (.xlsx)</span>
          </button>
        )}
      </div>

      {/* Unified Audit Trail Table Card */}
      <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[320px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#737373] pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset tag, device, actor, or audit details..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              size="compact"
              value={actionFilter}
              onValueChange={setActionFilter}
              aria-label="Filter by action"
              className="min-w-[140px]"
              options={[
                { value: "ALL", label: "All actions" },
                { value: "ASSIGN", label: "Assign" },
                { value: "RETURN", label: "Return" },
                { value: "TRANSFER", label: "Transfer" },
                { value: "REPLACEMENT", label: "Replacement" },
                { value: "CREATE", label: "Create" },
                { value: "UPDATE", label: "Update" },
                { value: "ARCHIVE", label: "Archive" },
              ]}
            />

            <Select
              size="compact"
              value={companyFilter}
              onValueChange={setCompanyFilter}
              aria-label="Filter by entity"
              className="min-w-[130px]"
              options={[
                { value: "ALL", label: "All entities" },
                ...companies.map((c) => ({ value: c.code, label: c.code })),
              ]}
            />

            <span className="font-mono font-num tabular-nums text-[13px] text-[#525252] whitespace-nowrap pl-1">
              {filteredLogs.length} audit entries
            </span>
          </div>
        </div>

        {/* Full-Width Scannable Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Timestamp
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Action
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Asset
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Entity
                </th>
                <th className="py-2.5 px-3 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Details &amp; rationale
                </th>
                <th className="py-2.5 pl-3 pr-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Actor
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#737373] text-xs">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#5B0017]" />
                    <span>Loading audit records...</span>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#737373] text-xs">
                    <History className="w-8 h-8 mx-auto mb-2 text-[#D4D4D4]" />
                    <p className="font-semibold text-[#171717]">No audit logs matching filters</p>
                    <p className="text-xs text-[#737373] mt-0.5">
                      Try clearing your search query or entity filter
                    </p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                    <td className="py-3 pl-4 pr-3 font-mono font-num tabular-nums text-xs text-[#525252] whitespace-nowrap">
                      {formatTimestamp(l.created_at)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">{getActionBadge(l.action)}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-mono font-num tabular-nums text-xs font-semibold text-[#5B0017] block">
                        {l.asset?.asset_tag || "—"}
                      </span>
                      <span className="text-xs text-[#737373] truncate max-w-[210px] block">
                        {l.asset?.asset_name || "—"}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <EntityBadge code={l.asset?.company?.code} size="xs" />
                    </td>
                    <td className="py-3 px-3 text-[13px] text-[#525252] max-w-md">
                      {l.notes || l.details || "—"}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-[13px] font-medium text-[#171717] whitespace-nowrap">
                      {l.performed_by || "System"}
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
