"use client";

import React, { useState, useEffect } from "react";
import { UserProfileDTO, UserRoleHistoryDTO } from "@/shared/types";
import { getUserRoleHistory } from "@/frontend/services/userManagementService";
import { History, X, ChevronRight } from "lucide-react";

interface UserRoleHistoryModalProps {
  isOpen: boolean;
  user: UserProfileDTO | null;
  onClose: () => void;
}

export default function UserRoleHistoryModal({
  isOpen,
  user,
  onClose,
}: UserRoleHistoryModalProps) {
  const [roleHistory, setRoleHistory] = useState<UserRoleHistoryDTO[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setRoleHistory([]);
    if (!isOpen || !user) return;
    let cancelled = false;
    setLoading(true);
    getUserRoleHistory(user.id)
      .then((list) => {
        if (!cancelled) setRoleHistory(list);
      })
      .catch((err) => {
        console.warn("Failed to load history:", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-lg border border-[#E5E5E5] w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F0F0] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#5B0017]" />
            <h3 className="font-semibold text-sm text-[#171717]">
              Audit History: {user.name} ({user.email})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-96 overflow-y-auto space-y-3 text-xs">
          {loading ? (
            <div className="py-8 text-center text-[#737373]">
              <div className="inline-block animate-spin rounded-full h-5 w-5 border-2 border-[#5B0017] border-t-transparent" />
              <p className="mt-2 text-xs">Loading audit history...</p>
            </div>
          ) : roleHistory.length === 0 ? (
            <div className="py-8 text-center text-[#737373]">
              <p className="font-semibold text-[#171717]">No role modifications recorded</p>
              <p className="text-[11px] text-[#737373] mt-1">
                Initial provisioned role: <strong className="font-mono">{user.role}</strong>
              </p>
            </div>
          ) : (
            roleHistory.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-[#F5F5F5] rounded-lg border border-[#E5E5E5] space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[#737373]">
                  <span>{new Date(item.createdAt).toLocaleString("id-ID")}</span>
                  <span className="font-mono text-[#737373]">
                    {item.changedByName || "Super Admin"}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  {item.oldRole && (
                    <>
                      <span className="px-1.5 py-0.5 rounded font-semibold bg-neutral-200 text-[#171717]">
                        {item.oldRole}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#737373]" />
                    </>
                  )}
                  <span className="px-1.5 py-0.5 rounded font-semibold bg-brand-50 text-[#5B0017] border border-brand-200">
                    {item.newRole}
                  </span>
                </div>

                <div className="text-[11px] text-[#525252]">
                  <span>Scope: </span>
                  {item.newAllCompanies ? (
                    <strong className="text-[#097350]">All Entities</strong>
                  ) : (item.newAllowedCompanies || []).length > 0 ? (
                    <strong className="font-mono">{item.newAllowedCompanies.join(", ")}</strong>
                  ) : (
                    <strong className="text-[#737373]">None (Zero Trust)</strong>
                  )}
                  <span className="mx-1">•</span>
                  <span>Status: {item.newIsActive ? "Active" : "Deactivated"}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 border-t border-[#F0F0F0] bg-white text-right">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#525252] rounded-md text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
