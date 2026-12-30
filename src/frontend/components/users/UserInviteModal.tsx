"use client";

import React, { useState, useEffect } from "react";
import { inviteUser } from "@/frontend/services/userManagementService";
import { AlertCircle, Mail, ShieldCheck, X } from "lucide-react";

interface UserInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvited: (message: string) => Promise<void> | void;
}

export default function UserInviteModal({
  isOpen,
  onClose,
  onInvited,
}: UserInviteModalProps) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setInviteEmail("");
      setInviteName("");
      setInlineError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;

    setSendingInvite(true);
    setInlineError(null);
    try {
      const res = await inviteUser({
        email: inviteEmail.trim(),
        name: inviteName.trim() || undefined,
      });

      if (!res.success) {
        throw new Error(res.error || "Failed to send invitation.");
      }

      await onInvited(res.message || `Invitation dispatched to ${inviteEmail}.`);
      setInviteEmail("");
      setInviteName("");
      onClose();
    } catch (err: any) {
      setInlineError(err.message || "Failed to invite user.");
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-lg border border-[#E5E5E5] w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F0F0] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-[#5B0017]" />
            <h3 className="font-semibold text-sm text-[#171717]">Invite New Platform User</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {inlineError && (
            <div
              role="alert"
              className="bg-[#FFEDEB] border border-[#E51227]/30 rounded-md p-2.5 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[#E51227] shrink-0 mt-0.5" />
              <p className="text-xs text-[#930012]">{inlineError}</p>
            </div>
          )}

          <div className="p-3 bg-[#EEF2FC] border border-[#3C61BE]/20 rounded-lg text-[#283890] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#3C61BE]" />
              <span>Mandatory Zero-Trust Provisioning</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              All newly invited users automatically receive the baseline{" "}
              <strong>EMPLOYEE</strong> role with <strong>zero company data access</strong>.
              After inviting the user, you can elevate their role and grant specific operating
              entities (GMD, GMC, TEL, RCI) at any time through <strong>Edit Permissions</strong>.
            </p>
          </div>

          <div>
            <label className="block font-medium text-[#525252] mb-1">
              Corporate Email Address <span className="text-[#E51227]">*</span>
            </label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full px-3 py-1.5 bg-white border border-[#E5E5E5] rounded-md text-xs text-[#171717] focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-medium text-[#525252] mb-1">Full Name</label>
            <input
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Maya Indah"
              className="w-full px-3 py-1.5 bg-white border border-[#E5E5E5] rounded-md text-xs text-[#171717] focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017]/20 focus:outline-none"
            />
          </div>

          <div className="pt-3 border-t border-[#F0F0F0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-[#E5E5E5] hover:bg-[#F5F5F5] text-[#525252] rounded-md font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sendingInvite}
              className="px-4 py-2 bg-[#5B0017] hover:bg-[#881237] text-white rounded-md font-medium transition-colors disabled:opacity-50"
            >
              {sendingInvite ? "Sending Invitation..." : "Send Secure Invitation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
