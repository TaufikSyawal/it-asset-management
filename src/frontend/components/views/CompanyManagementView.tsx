"use client";

import React, { useState, useEffect, useMemo } from "react";
import { UserRole, CompanyDTO } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import { sortByEntityOrder } from "@/shared/format";
import AccessDeniedView from "./AccessDeniedView";
import {
  getCompanies,
  createCompany,
  updateCompany,
  toggleCompanyStatus,
} from "@/frontend/services/companyService";
import {
  Plus,
  Power,
  X,
  AlertCircle,
  RefreshCw,
  Search,
  Building2,
} from "lucide-react";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { useToast } from "@/frontend/components/ui/ToastProvider";
import { Select } from "@/frontend/components/ui/Select";
import { EntityBadge } from "@/frontend/components/ui/EntityBadge";
import { Icon } from "@/frontend/components/ui/Icon";

interface CompanyManagementViewProps {
  currentRole: UserRole;
  onRefreshMetadata?: () => void;
  onReturnToLanding?: () => void;
}

export default function CompanyManagementView({
  currentRole,
  onRefreshMetadata,
  onReturnToLanding,
}: CompanyManagementViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const toast = useToast();
  const [companies, setCompanies] = useState<CompanyDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [companyPendingToggle, setCompanyPendingToggle] = useState<CompanyDTO | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyDTO | null>(null);
  const [modalCode, setModalCode] = useState("");
  const [modalName, setModalName] = useState("");
  const [modalDescription, setModalDescription] = useState("");
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const isAuthorized = permissions.canManageCompanies && currentRole === "SUPER_ADMIN";

  useEffect(() => {
    if (isAuthorized) {
      loadCompanies();
    }
  }, [isAuthorized]);

  const loadCompanies = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCompanies(true);
      setCompanies(sortByEntityOrder(data));
    } catch (err: any) {
      setError(err.message || "Failed to load corporate entities.");
    } finally {
      setLoading(false);
    }
  };

  const orderedCompanies = useMemo(() => sortByEntityOrder(companies), [companies]);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedCompanies.filter((c) => {
      const isActive = c.isActive ?? c.is_active ?? true;
      if (statusFilter === "ACTIVE" && !isActive) return false;
      if (statusFilter === "INACTIVE" && isActive) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q)
      );
    });
  }, [orderedCompanies, searchQuery, statusFilter]);

  const totalEntities = orderedCompanies.length;
  const activeEntities = orderedCompanies.filter(
    (c) => c.isActive ?? c.is_active ?? true
  ).length;
  const totalRegisteredAssets = orderedCompanies.reduce(
    (sum, c) => sum + (c._count?.assets || 0),
    0
  );
  const totalActiveEmployees = orderedCompanies.reduce(
    (sum, c) => sum + (c._count?.employees || 0),
    0
  );

  if (!isAuthorized) {
    return (
      <AccessDeniedView
        requestedModule="Company Management"
        currentRole={currentRole}
        onReturnToLanding={onReturnToLanding || (() => {})}
      />
    );
  }

  const handleOpenAddModal = () => {
    setEditingCompany(null);
    setModalCode("");
    setModalName("");
    setModalDescription("");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (comp: CompanyDTO) => {
    setEditingCompany(comp);
    setModalCode(comp.code);
    setModalName(comp.name);
    setModalDescription(comp.description || "");
    setModalError(null);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setModalSaving(true);
    try {
      if (editingCompany) {
        await updateCompany(editingCompany.id, {
          name: modalName.trim(),
          description: modalDescription.trim(),
        });
        toast.success("Entity updated", `${editingCompany.code} details saved.`);
      } else {
        const cleanCode = modalCode.trim().toUpperCase();
        await createCompany({
          code: cleanCode,
          name: modalName.trim(),
          description: modalDescription.trim(),
        });
        toast.success("Entity registered", `${cleanCode} added to directory.`);
      }
      setIsModalOpen(false);
      loadCompanies();
      if (onRefreshMetadata) onRefreshMetadata();
    } catch (err: any) {
      setModalError(err.message || "Failed to save company entity.");
    } finally {
      setModalSaving(false);
    }
  };

  const handleToggleStatus = (comp: CompanyDTO) => {
    setCompanyPendingToggle(comp);
  };

  const handleConfirmToggleStatus = async () => {
    if (!companyPendingToggle) return;
    const comp = companyPendingToggle;
    const isCurrentlyActive = comp.isActive ?? comp.is_active ?? true;
    setTogglingStatus(true);

    try {
      await toggleCompanyStatus(comp.id, !isCurrentlyActive);
      toast.success(
        isCurrentlyActive ? "Entity deactivated" : "Entity reactivated",
        `${comp.code} (${comp.name})`
      );
      setCompanyPendingToggle(null);
      loadCompanies();
      if (onRefreshMetadata) onRefreshMetadata();
    } catch (err: any) {
      const msg = err.message || "Failed to toggle company status.";
      setError(msg);
      toast.error("Failed to update entity", msg);
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Unified 4-Tile KPI Strip */}
      <dl className="bg-white rounded-lg border border-[#E5E5E5] grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#F0F0F0] overflow-hidden">
        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Total entities</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#171717]">
            {totalEntities}
          </dd>
        </div>

        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Active entities</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#097350]">
            {activeEntities}
          </dd>
        </div>

        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Registered assets</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#171717]">
            {totalRegisteredAssets}
          </dd>
        </div>

        <div className="p-5 flex flex-col gap-1.5">
          <dt className="text-sm font-semibold text-[#171717]">Active employees</dt>
          <dd className="text-[28px] leading-[34px] font-semibold font-mono tabular-nums text-[#171717]">
            {totalActiveEmployees}
          </dd>
        </div>
      </dl>

      {error && (
        <div
          role="alert"
          className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-3 text-xs text-[#930012] flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="text-[#930012] hover:text-[#171717]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Full-Width Entity Directory Table Card */}
      <section className="bg-white rounded-lg border border-[#E5E5E5] overflow-hidden">
        {/* Card Toolbar */}
        <div className="px-4 py-3 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64 sm:w-72">
              <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search entity code or company name..."
                aria-label="Search entity code or company name"
                className="w-full h-8 pl-9 pr-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 transition-colors"
              />
            </div>

            <Select
              size="compact"
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as "ALL" | "ACTIVE" | "INACTIVE")}
              aria-label="Filter by status"
              className="min-w-[130px]"
              options={[
                { value: "ALL", label: "All statuses" },
                { value: "ACTIVE", label: "Active" },
                { value: "INACTIVE", label: "Inactive" },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadCompanies}
              disabled={loading}
              aria-label="Refresh entity directory"
              title="Refresh entity directory"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white border border-[#E5E5E5] text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md bg-[#5B0017] hover:bg-[#881237] text-white text-[13px] font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>Register entity</span>
            </button>
          </div>
        </div>

        {/* Dense Scannable Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F5F5] border-b border-[#E5E5E5]">
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Entity
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Company name
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Description
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                  Hardware assets
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                  Employees
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] whitespace-nowrap">
                  Status
                </th>
                <th className="py-2.5 px-4 text-xs font-medium text-[#525252] text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {loading && orderedCompanies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-xs text-[#737373]">
                    Loading corporate entities...
                  </td>
                </tr>
              ) : filteredCompanies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
                    <Building2 className="w-8 h-8 mx-auto text-[#737373] stroke-1 mb-2" />
                    <p className="text-sm font-semibold text-[#171717]">No entities match your filter</p>
                    <p className="text-xs text-[#525252] mt-0.5">
                      Adjust your search query or status filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCompanies.map((c) => {
                  const isActive = c.isActive ?? c.is_active ?? true;
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-[#F5F5F5]/60 transition-colors ${
                        !isActive ? "opacity-70" : ""
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <EntityBadge code={c.code} size="sm" showDot />
                      </td>
                      <td className="py-3 px-4 text-[13px] font-medium text-[#171717] whitespace-nowrap">
                        {c.name}
                      </td>
                      <td className="py-3 px-4 text-[13px] text-[#525252] max-w-md truncate">
                        {c.description || "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                        {c._count?.assets || 0}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[13px] font-semibold text-[#171717] whitespace-nowrap">
                        {c._count?.employees || 0}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#EBF9F4] text-[#097350] text-xs font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1BB17D]" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F5F5F5] text-[#525252] text-xs font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#737373]" />
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(c)}
                            aria-label={`Edit ${c.code}`}
                            title="Edit entity details"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#525252] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors"
                          >
                            <Icon name="pencil" size="xs" decorative />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(c)}
                            aria-label={isActive ? `Deactivate ${c.code}` : `Reactivate ${c.code}`}
                            title={isActive ? "Deactivate entity" : "Reactivate entity"}
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                              isActive
                                ? "text-[#E51227] hover:bg-[#FFEDEB]"
                                : "text-[#097350] hover:bg-[#EBF9F4]"
                            }`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Quiet Footer Note */}
        <div className="px-4 py-3 bg-[#FAFAFA] border-t border-[#F0F0F0]">
          <p className="text-xs text-[#737373]">
            Entity scopes synchronize automatically across inventory filters, QR labels, stock opname audits, and employee directories.
          </p>
        </div>
      </section>

      {/* Add / Edit Entity Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#171717]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-lg shadow-xl border border-[#E5E5E5] max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
              <h3 className="font-semibold text-base text-[#171717]">
                {editingCompany ? `Edit entity: ${editingCompany.code}` : "Register new entity"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div
                  role="alert"
                  className="p-2.5 bg-[#FFEDEB] border border-[#E51227]/30 rounded-md text-xs text-[#930012] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block font-medium text-[#171717] mb-1">
                  Entity code <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingCompany}
                  value={modalCode}
                  onChange={(e) => setModalCode(e.target.value.toUpperCase())}
                  placeholder="e.g. RCI"
                  maxLength={10}
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] font-mono font-semibold uppercase text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15 disabled:bg-[#F5F5F5] disabled:text-[#737373]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#171717] mb-1">
                  Company name <span className="text-[#E51227]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  placeholder="e.g. PT Reka Cipta Integrasi"
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15"
                />
              </div>

              <div>
                <label className="block font-medium text-[#171717] mb-1">
                  Description / remarks
                </label>
                <textarea
                  rows={3}
                  value={modalDescription}
                  onChange={(e) => setModalDescription(e.target.value)}
                  placeholder="e.g. Resource & Commercial Infrastructure"
                  className="w-full px-3 py-2 bg-white border border-[#E5E5E5] rounded-md text-[13px] text-[#171717] focus:outline-none focus:border-[#881237] focus:ring-2 focus:ring-[#5B0017]/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F0F0F0]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-9 px-4 border border-[#E5E5E5] text-[#171717] bg-white hover:bg-[#F5F5F5] rounded-md text-[13px] font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSaving}
                  className="h-9 px-4 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md text-[13px] font-medium transition-colors disabled:opacity-50"
                >
                  {modalSaving ? "Saving..." : editingCompany ? "Save changes" : "Register entity"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {companyPendingToggle && (
        <ConfirmActionModal
          isOpen={Boolean(companyPendingToggle)}
          onClose={() => !togglingStatus && setCompanyPendingToggle(null)}
          onConfirm={handleConfirmToggleStatus}
          loading={togglingStatus}
          tone={
            (companyPendingToggle.isActive ?? companyPendingToggle.is_active ?? true)
              ? "danger"
              : "success"
          }
          icon={<Power className="w-5 h-5" />}
          title={
            (companyPendingToggle.isActive ?? companyPendingToggle.is_active ?? true)
              ? "Deactivate operating entity"
              : "Reactivate operating entity"
          }
          description={
            (companyPendingToggle.isActive ?? companyPendingToggle.is_active ?? true)
              ? "This entity will be marked inactive and hidden from new asset and employee assignments."
              : "Restore active status for this operating entity across inventory and assignments."
          }
          confirmLabel={
            (companyPendingToggle.isActive ?? companyPendingToggle.is_active ?? true)
              ? "Deactivate entity"
              : "Reactivate entity"
          }
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Entity code</span>
            <span className="text-xs font-mono font-semibold text-[#171717] text-right">
              {companyPendingToggle.code}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#525252]">Entity name</span>
            <span className="text-[13px] font-medium text-[#171717] text-right">
              {companyPendingToggle.name}
            </span>
          </div>
        </ConfirmActionModal>
      )}
    </div>
  );
}
