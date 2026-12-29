"use client";

import React, { useState } from "react";
import { EmployeeDTO, AssetDTO, CompanyDTO, UserRole } from "@/shared/types";
import {
  Users,
  Building,
  Mail,
  Search,
  Plus,
  X,
  AlertCircle,
  ChevronRight,
  LayoutGrid,
  Table as TableIcon,
  UserX,
  RotateCcw,
} from "lucide-react";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { Icon } from "@/frontend/components/ui/Icon";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { createEmployee, updateEmployee } from "@/frontend/services/employeeService";

interface EmployeesViewProps {
  employees: EmployeeDTO[];
  assets: AssetDTO[];
  companies: CompanyDTO[];
  currentRole: UserRole;
  onViewAssetDetails: (asset: AssetDTO) => void;
  onAssignToEmployee: (employeeId: string) => void;
  onRefreshMetadata: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function EmployeesView({
  employees,
  assets,
  companies,
  currentRole,
  onViewAssetDetails,
  onAssignToEmployee,
  onRefreshMetadata,
}: EmployeesViewProps) {
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "TABLE">("GRID");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Add/Edit employee form state
  const [newName, setNewName] = useState("");
  const [newEmpId, setNewEmpId] = useState("");
  const [newCompanyId, setNewCompanyId] = useState(companies[0]?.id || "");
  const [newDept, setNewDept] = useState("Operations");
  const [newEmail, setNewEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const permissions = ROLE_PERMISSIONS[currentRole];
  const isSuperAdmin = currentRole === "SUPER_ADMIN";
  const [editingId, setEditingId] = useState<string | null>(null);
  const [employeeToToggle, setEmployeeToToggle] = useState<EmployeeDTO | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const openAddModal = (companyId: string) => {
    setEditingId(null);
    setError(null);
    setNewName("");
    setNewEmpId("");
    setNewEmail("");
    setNewDept("Operations");
    setNewCompanyId(companyId);
    setIsAddModalOpen(true);
  };

  const openEditModal = (emp: EmployeeDTO) => {
    setEditingId(emp.id);
    setError(null);
    setNewName(emp.name);
    setNewEmpId(emp.employeeId);
    setNewEmail(emp.email || "");
    setNewDept(emp.department || "");
    setNewCompanyId(emp.companyId);
    setIsAddModalOpen(true);
  };

  const handleToggleStatus = (emp: EmployeeDTO) => {
    setToggleError(null);
    setEmployeeToToggle(emp);
  };

  const confirmToggleStatus = async () => {
    if (!employeeToToggle) return;
    const deactivate = employeeToToggle.status !== "INACTIVE";
    setTogglingStatus(true);
    setToggleError(null);
    try {
      const res = await updateEmployee(employeeToToggle.id, {
        status: deactivate ? "INACTIVE" : "ACTIVE",
      });
      if (res.error) {
        setToggleError(res.error);
        return;
      }
      setEmployeeToToggle(null);
      onRefreshMetadata();
    } catch (err: any) {
      setToggleError(err?.message || "Failed to update employee status");
    } finally {
      setTogglingStatus(false);
    }
  };

  const filteredEmployees = employees.filter((emp) => {
    if (companyFilter !== "ALL" && emp.companyId !== companyFilter) return false;
    if (statusFilter !== "ALL" && emp.status !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      emp.name.toLowerCase().includes(q) ||
      emp.employeeId.toLowerCase().includes(q) ||
      (emp.department && emp.department.toLowerCase().includes(q)) ||
      (emp.email && emp.email.toLowerCase().includes(q))
    );
  });

  // KPI calculations
  const totalCount = employees.length;
  const activeCount = employees.filter((e) => e.status === "ACTIVE").length;
  const inactiveOrResignedCount = employees.filter((e) => e.status !== "ACTIVE").length;
  const employeeIdsWithAssets = new Set(
    assets.map((a) => a.assignedEmployeeId).filter((id): id is string => Boolean(id))
  );
  const holdingAssetsCount = employees.filter((e) => employeeIdsWithAssets.has(e.id)).length;

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const fields = {
        name: newName.trim(),
        employeeId: newEmpId.trim(),
        companyId: newCompanyId,
        department: newDept.trim(),
        email: newEmail.trim(),
      };
      const res = editingId
        ? await updateEmployee(editingId, fields)
        : await createEmployee(fields);

      if (res.error) {
        throw new Error(res.error);
      }

      setIsAddModalOpen(false);
      setNewName("");
      setNewEmpId("");
      setNewEmail("");
      onRefreshMetadata();
    } catch (err: any) {
      setError(err.message || "Failed to save employee");
    } finally {
      setLoading(false);
    }
  };

  const renderStatusPill = (status: string) => {
    if (status === "ACTIVE") return null;
    if (status === "RESIGNED") {
      return (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#FFEDEB] text-[#930012]">
          Resigned
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#FEF3C7] text-[#92400E]">
        Inactive
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Compact 4-Tile KPI Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Total personnel</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#171717]">
            {totalCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Active employees</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#097350]">
            {activeCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Holding company assets</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#3C61BE]">
            {holdingAssetsCount}
          </dd>
        </div>
        <div className="px-5 py-4 flex flex-col gap-1">
          <dt className="text-sm font-semibold text-[#171717]">Inactive / Resigned</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono font-num tabular-nums text-[#B45309]">
            {inactiveOrResignedCount}
          </dd>
        </div>
      </dl>

      {/* 2. Clean Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-[280px]">
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, department, or email..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
            />
          </div>

          <Select
            size="compact"
            value={companyFilter}
            onValueChange={setCompanyFilter}
            aria-label="Filter by company entity"
            className="min-w-[130px]"
            options={[
              { value: "ALL", label: "All entities" },
              ...companies.map((c) => ({ value: c.id, label: c.code })),
            ]}
          />

          <Select
            size="compact"
            value={statusFilter}
            onValueChange={setStatusFilter}
            aria-label="Filter by employee status"
            className="min-w-[130px]"
            options={[
              { value: "ALL", label: "All statuses" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
              { value: "RESIGNED", label: "Resigned" },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-mono font-num tabular-nums text-[#525252]">
            {filteredEmployees.length} personnel
          </span>

          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F5F5F5] border border-[#E5E5E5] gap-0.5">
            <button
              type="button"
              onClick={() => setViewMode("GRID")}
              aria-pressed={viewMode === "GRID"}
              className={`h-7 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === "GRID"
                  ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                  : "text-[#525252] hover:text-[#171717]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid view</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("TABLE")}
              aria-pressed={viewMode === "TABLE"}
              className={`h-7 px-2.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === "TABLE"
                  ? "bg-white text-[#5B0017] border border-[#E5E5E5]"
                  : "text-[#525252] hover:text-[#171717]"
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table view</span>
            </button>
          </div>

          {permissions.canCreateAssets && (
            <button
              type="button"
              onClick={() => openAddModal(companies[0]?.id || "")}
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add employee</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Personnel Directory (Grid or Table) */}
      {filteredEmployees.length === 0 ? (
        <div className="p-12 text-center bg-white border border-[#E5E5E5] rounded-lg">
          <div className="w-11 h-11 bg-[#F5F5F5] rounded-full flex items-center justify-center mx-auto mb-3 text-[#737373]">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-[#171717]">No personnel found</h3>
          <p className="text-xs text-[#737373] max-w-sm mx-auto mt-1 mb-4">
            {search
              ? "No employees match your search query."
              : "No employees registered for the selected filters."}
          </p>
          {permissions.canCreateAssets && (
            <button
              type="button"
              onClick={() =>
                openAddModal(companyFilter !== "ALL" ? companyFilter : companies[0]?.id || "")
              }
              className="h-8 px-3 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add employee</span>
            </button>
          )}
        </div>
      ) : viewMode === "TABLE" ? (
        <div className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                  <th className="py-2.5 pl-4 pr-3 text-xs font-medium text-[#525252]">Employee</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Entity</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Department</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Status</th>
                  <th className="py-2.5 px-3 text-xs font-medium text-[#525252]">Assigned devices</th>
                  <th className="py-2.5 pl-3 pr-4 text-right text-xs font-medium text-[#525252]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {filteredEmployees.map((emp) => {
                  const assignedDevices = assets.filter((a) => a.assignedEmployeeId === emp.id);
                  return (
                    <tr key={emp.id} className="hover:bg-[#F5F5F5]/60 transition-colors">
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#F5F5F5] text-[#5B0017] text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(emp.name)}
                          </div>
                          <div>
                            <span className="text-[13px] font-semibold text-[#171717] block">
                              {emp.name}
                            </span>
                            <span className="text-xs font-mono font-num text-[#737373]">
                              {emp.employeeId}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <EntityBadge code={emp.company?.code} size="xs" />
                      </td>
                      <td className="py-3 px-3 text-xs text-[#525252] max-w-[220px]">
                        <div className="truncate">{emp.department || "General Operations"}</div>
                        {emp.email && (
                          <div className="text-[11px] text-[#737373] truncate">{emp.email}</div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {renderStatusPill(emp.status) || (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EBF9F4] text-[#097350]">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {assignedDevices.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {assignedDevices.map((dev) => (
                              <button
                                key={dev.id}
                                type="button"
                                onClick={() => onViewAssetDetails(dev)}
                                className="px-2 py-0.5 rounded bg-[#F5F5F5] hover:bg-[#F5E9EC] text-xs font-mono font-num text-[#171717] hover:text-[#5B0017] transition-colors"
                              >
                                {dev.assetTag}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-[#737373]">None</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap space-x-3">
                        {isSuperAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[#171717] transition-colors"
                            >
                              <Icon name="pencil" size="xs" decorative />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(emp)}
                              className={`text-xs font-medium transition-colors ${
                                emp.status === "INACTIVE"
                                  ? "text-[#097350] hover:text-[#075c40]"
                                  : "text-[#E51227] hover:text-[#C40F21]"
                              }`}
                            >
                              {emp.status === "INACTIVE" ? "Reactivate" : "Deactivate"}
                            </button>
                          </>
                        )}
                        {permissions.canAssignAssets && emp.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => onAssignToEmployee(emp.id)}
                            className="text-xs font-medium text-[#5B0017] hover:text-[#881237]"
                          >
                            + Assign device
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredEmployees.map((emp) => {
            const assignedDevices = assets.filter((a) => a.assignedEmployeeId === emp.id);

            return (
              <article
                key={emp.id}
                className="bg-white p-5 rounded-lg border border-[#E5E5E5] hover:border-[#D4D4D4] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#F5F5F5] text-[#5B0017] text-[13px] font-semibold flex items-center justify-center shrink-0">
                        {getInitials(emp.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] leading-[22px] font-semibold text-[#171717] truncate">
                          {emp.name}
                        </h3>
                        <p className="text-xs font-mono font-num text-[#737373]">
                          {emp.employeeId}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {renderStatusPill(emp.status)}
                      <EntityBadge code={emp.company?.code} size="xs" />
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="flex flex-col gap-1 text-[13px] text-[#525252]">
                    <div className="flex items-center gap-2">
                      <Building className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                      <span className="truncate">{emp.department || "General Operations"}</span>
                    </div>
                    {emp.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                    )}
                  </div>

                  {/* Assigned Hardware */}
                  <div className="border-t border-[#F0F0F0] pt-3 flex flex-col gap-1.5">
                    <p className="text-xs font-medium text-[#525252]">
                      Assigned devices ({assignedDevices.length})
                    </p>
                    {assignedDevices.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {assignedDevices.map((dev) => (
                          <button
                            key={dev.id}
                            type="button"
                            onClick={() => onViewAssetDetails(dev)}
                            className="group w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#F5F5F5]/75 hover:bg-[#F5F5F5] border border-transparent hover:border-[#E5E5E5] transition-colors text-left"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-num text-xs font-medium text-[#171717] shrink-0">
                                {dev.assetTag}
                              </span>
                              <span className="text-xs text-[#525252] truncate">
                                {dev.assetName}
                              </span>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-[#737373] group-hover:text-[#171717] shrink-0" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-[#737373]">No active devices assigned</span>
                    )}
                  </div>
                </div>

                {/* Card Footer */}
                {(isSuperAdmin || (permissions.canAssignAssets && emp.status === "ACTIVE")) && (
                  <div className="border-t border-[#F0F0F0] pt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      {isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#525252] hover:text-[#171717] transition-colors"
                          >
                            <Icon name="pencil" size="xs" decorative />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(emp)}
                            className={`text-xs font-medium transition-colors ${
                              emp.status === "INACTIVE"
                                ? "text-[#097350] hover:text-[#075c40]"
                                : "text-[#E51227] hover:text-[#C40F21]"
                            }`}
                          >
                            {emp.status === "INACTIVE" ? "Reactivate" : "Deactivate"}
                          </button>
                        </>
                      )}
                    </div>
                    {permissions.canAssignAssets && emp.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => onAssignToEmployee(emp.id)}
                        className="text-xs font-medium text-[#5B0017] hover:text-[#881237] transition-colors"
                      >
                        + Assign device
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#171717]/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-[#E5E5E5] shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-[#E5E5E5] flex items-center justify-between">
              <h3 className="font-semibold text-[15px] text-[#171717]">
                {editingId ? "Edit employee" : "Add employee"}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] rounded-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="p-6 space-y-4 text-xs">
              {error && (
                <div className="p-2.5 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-[#930012] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#E51227]" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block font-medium text-[#525252] mb-1">
                  Full name <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Hendra Gunawan"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-[#525252] mb-1">
                  Employee ID <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newEmpId}
                  onChange={(e) => setNewEmpId(e.target.value)}
                  placeholder="e.g. EMP-00109"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] font-mono font-num text-[#171717] focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-[#525252] mb-1">
                  Company entity <span className="text-[#E51227]">*</span>
                </label>
                <Select
                  size="compact"
                  value={newCompanyId}
                  onValueChange={setNewCompanyId}
                  aria-label="Company Entity"
                  className="w-full"
                  options={companies.map((c) => ({ value: c.id, label: c.code }))}
                />
              </div>

              <div>
                <label className="block font-medium text-[#525252] mb-1">Department</label>
                <input
                  type="text"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  placeholder="e.g. Finance, Software Lab, Operations"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-[#525252] mb-1">Corporate email</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="e.g. hendra.g@company.internal"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-[#E5E5E5] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="h-9 px-4 bg-white border border-[#E5E5E5] rounded-md text-[13px] font-medium text-[#171717] hover:bg-[#F5F5F5] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="h-9 px-4 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium transition-colors disabled:opacity-50"
                >
                  {loading ? "Saving..." : editingId ? "Save changes" : "Add to directory"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate / Reactivate Employee Confirmation Modal */}
      {(() => {
        const isDeactivating = employeeToToggle ? employeeToToggle.status !== "INACTIVE" : true;
        const heldDevices = employeeToToggle
          ? assets.filter((a) => a.assignedEmployeeId === employeeToToggle.id)
          : [];
        return (
          <ConfirmActionModal
            isOpen={!!employeeToToggle}
            onClose={() => {
              if (!togglingStatus) {
                setEmployeeToToggle(null);
                setToggleError(null);
              }
            }}
            onConfirm={confirmToggleStatus}
            tone={isDeactivating ? "danger" : "success"}
            icon={
              isDeactivating ? (
                <UserX className="w-5 h-5" />
              ) : (
                <RotateCcw className="w-5 h-5" />
              )
            }
            title={
              employeeToToggle
                ? isDeactivating
                  ? `Deactivate ${employeeToToggle.name}?`
                  : `Reactivate ${employeeToToggle.name}?`
                : "Update employee status?"
            }
            description={
              isDeactivating
                ? "This employee will be marked as inactive and cannot receive new hardware assignments. Past custody records remain preserved."
                : "This employee will be restored to active status and can receive new hardware assignments."
            }
            confirmLabel={isDeactivating ? "Deactivate employee" : "Reactivate employee"}
            loading={togglingStatus}
            error={toggleError}
          >
            {employeeToToggle && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-white border border-[#E5E5E5] text-[#5B0017] text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(employeeToToggle.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#171717] truncate">
                        {employeeToToggle.name}
                      </p>
                      <p className="font-mono font-num tabular-nums text-xs text-[#525252]">
                        {employeeToToggle.employeeId}
                      </p>
                    </div>
                  </div>
                  <EntityBadge code={employeeToToggle.company?.code} size="xs" />
                </div>

                {isDeactivating && heldDevices.length > 0 && (
                  <div className="border-t border-[#E5E5E5] pt-2 flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#B45309] shrink-0 mt-1.5" />
                    <p className="text-xs text-[#525252]">
                      Currently holding {heldDevices.length} assigned{" "}
                      {heldDevices.length === 1 ? "device" : "devices"} (
                      <span className="font-mono font-num tabular-nums text-[#171717]">
                        {heldDevices.map((d) => d.assetTag).join(", ")}
                      </span>
                      ) — consider returning or transferring custody.
                    </p>
                  </div>
                )}
              </>
            )}
          </ConfirmActionModal>
        );
      })()}
    </div>
  );
}
