"use client";

import React, { useState, useEffect } from "react";
import { UserRole, CompanyDTO } from "@/shared/types";
import { ROLE_PERMISSIONS } from "@/shared/permissions";
import AccessDeniedView from "./AccessDeniedView";
import {
  getCompanies,
  createCompany,
  updateCompany,
  toggleCompanyStatus,
} from "@/frontend/services/companyService";
import {
  Building2,
  Plus,
  Edit2,
  Power,
  X,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Layers,
  Users,
} from "lucide-react";
import ConfirmActionModal from "@/frontend/components/ui/ConfirmActionModal";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface CompanyManagementViewProps {
  currentRole: UserRole;
  onRefreshMetadata?: () => void;
}

export default function CompanyManagementView({
  currentRole,
  onRefreshMetadata,
}: CompanyManagementViewProps) {
  const permissions = ROLE_PERMISSIONS[currentRole];
  const [companies, setCompanies] = useState<CompanyDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [companyPendingToggle, setCompanyPendingToggle] = useState<CompanyDTO | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const toast = useToast();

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
      setCompanies(data);
    } catch (err: any) {
      setError(err.message || "Failed to load corporate entities.");
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthorized) {
    return (
      <AccessDeniedView
        requestedModule="Company Management"
        currentRole={currentRole}
        onReturnToLanding={() => {}}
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
          name: modalName,
          description: modalDescription,
        });
        setSuccess(`Company ${editingCompany.code} updated successfully.`);
      } else {
        await createCompany({
          code: modalCode.trim().toUpperCase(),
          name: modalName.trim(),
          description: modalDescription.trim(),
        });
        setSuccess(`Company ${modalCode.toUpperCase()} registered successfully.`);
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
      const statusMsg = `Company ${comp.code} ${isCurrentlyActive ? "deactivated" : "reactivated"}.`;
      setSuccess(statusMsg);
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-purple-50 text-purple-700 rounded-lg">
              <Building2 className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Company Entity Governance
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Multi-tenant corporate legal entities, codes, and inventory distribution
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadCompanies}
            disabled={loading}
            className="p-2 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors"
            title="Refresh entities"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-purple-500/20 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Register Entity</span>
          </button>
        </div>
      </div>

      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{success}</span>
          </div>
          <button onClick={() => setSuccess(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-700 hover:text-rose-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Companies Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3.5 px-4">Entity Code</th>
                <th className="py-3.5 px-4">Legal Company Name</th>
                <th className="py-3.5 px-4">Description</th>
                <th className="py-3.5 px-4 text-center">Assets Count</th>
                <th className="py-3.5 px-4 text-center">Employees</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => {
                const isActive = c.isActive ?? c.is_active ?? true;
                return (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-slate-900 px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs">
                        {c.code}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">{c.name}</td>
                    <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate">{c.description || "-"}</td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                        <Layers className="w-3 h-3 text-slate-400" />
                        {c._count?.assets || 0}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                        <Users className="w-3 h-3 text-slate-400" />
                        {c._count?.employees || 0}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleOpenEditModal(c)}
                          className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Edit Entity Details"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleStatus(c)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            isActive
                              ? "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                          }`}
                          title={isActive ? "Deactivate Entity" : "Activate Entity"}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-sm text-slate-900">
                {editingCompany ? `Edit Entity: ${editingCompany.code}` : "Register New Entity"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2 mb-4">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Entity Code * (e.g. GMD, GMC, TEL, RCI)
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingCompany}
                  value={modalCode}
                  onChange={(e) => setModalCode(e.target.value.toUpperCase())}
                  placeholder="e.g. RCI"
                  maxLength={10}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-purple-500 focus:outline-hidden disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Full Legal Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  placeholder="e.g. PT Reka Cipta Integrasi"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Entity Description / Remarks
                </label>
                <textarea
                  rows={3}
                  value={modalDescription}
                  onChange={(e) => setModalDescription(e.target.value)}
                  placeholder="e.g. Enterprise Cloud Operations & Infrastructure"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={modalSaving}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-semibold shadow-sm shadow-purple-500/20 transition-all"
                >
                  {modalSaving ? "Saving..." : editingCompany ? "Save Changes" : "Register Entity"}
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

