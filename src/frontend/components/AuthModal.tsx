"use client";

import React, { useEffect, useState } from "react";
import {
  signIn,
  requestPasswordReset,
  setNewPassword,
  getAuthLinkType,
} from "@/frontend/services/authService";
import { UserSession } from "@/shared/types";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onSuccess: (user: UserSession) => void;
  localModeBanner?: boolean;
  onReturnToWorkspace?: () => void;
}

type AuthMode = "SIGN_IN" | "FORGOT_PASSWORD" | "SET_PASSWORD";

export default function AuthModal({
  isOpen,
  onSuccess,
  localModeBanner = false,
  onReturnToWorkspace,
}: AuthModalProps) {
  // An invite or recovery link opens the Set Password form first
  const [linkType] = useState(() => getAuthLinkType());
  const [mode, setMode] = useState<AuthMode>(() =>
    getAuthLinkType() ? "SET_PASSWORD" : "SIGN_IN"
  );

  // Form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Password visibility toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(false);

  // Clear sensitive password fields whenever modal/view opens or closes
  useEffect(() => {
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    if (!isOpen) {
      setError(null);
      setInfoMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setError(null);
    setInfoMessage(null);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const switchMode = (newMode: AuthMode) => {
    resetForm();
    setMode(newMode);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown || loading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@") || !password) {
      setError("Invalid email or password. Please check your credentials.");
      return;
    }

    setError(null);
    setInfoMessage(null);
    setLoading(true);

    try {
      const res = await signIn({ email: trimmedEmail, password });
      if (res.error || !res.user) {
        setError(
          res.error || "Invalid email or password. Please check your credentials."
        );
        // Apply temporary client-side cooldown to mitigate rapid-fire brute-force attempts
        setCooldown(true);
        setTimeout(() => setCooldown(false), 2000);
      } else {
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        onSuccess(res.user);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown || loading) return;
    setError(null);
    setInfoMessage(null);

    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid corporate email address.");
      return;
    }

    setLoading(true);

    try {
      const res = await requestPasswordReset(email.trim());
      if (res.error) {
        setError(res.error);
      } else {
        setInfoMessage(
          res.message ||
            "Recovery link sent. Check your corporate inbox to continue."
        );
      }
    } catch (err: any) {
      setError(err.message || "Failed to process password recovery request.");
    } finally {
      setLoading(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setInfoMessage(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match. Please re-enter.");
      return;
    }

    setLoading(true);
    try {
      const res = await setNewPassword(password);
      if (!res.success) {
        setError(res.error || "Failed to set the new password.");
        return;
      }
      if (res.email) setEmail(res.email);
      resetForm();
      setMode("SIGN_IN");
      setInfoMessage("Password updated. Sign in with your new credentials.");
    } catch (err: any) {
      setError(err.message || "Failed to set the new password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F5F5F5] text-[#171717] antialiased selection:bg-[#F5E9EC] selection:text-[#5A0A1B]">
      {/* Left Brand Rail (42% / 5 of 12 cols on desktop, compact header on mobile) */}
      <aside className="lg:col-span-5 relative bg-[#5B0017] text-white flex flex-col justify-between px-6 py-6 sm:px-10 sm:py-8 lg:px-12 lg:py-12 overflow-hidden">
        {/* Subtle architectural grid lines at 6% opacity */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="arch-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#arch-grid)" />
        </svg>

        {/* Top Brand Mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 2.5L20.5 7.25V16.75L12 21.5L3.5 16.75V7.25L12 2.5Z"
                stroke="#FFFFFF"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M12 21.5V12M12 12L20.5 7.25M12 12L3.5 7.25"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-[18px] leading-[24px] font-semibold text-white tracking-[-0.01em]">
              ITAM
            </span>
            <span className="text-[13px] leading-[18px] text-white/80">
              IT Asset Management
            </span>
          </div>
        </div>

        {/* Middle Editorial Statement */}
        <div className="relative z-10 my-8 lg:my-0 max-w-md hidden sm:block">
          <h1 className="text-[28px] leading-[34px] lg:text-[36px] lg:leading-[42px] tracking-[-0.02em] font-semibold text-white">
            Unified asset governance across group entities.
          </h1>
          <p className="mt-4 text-[14px] leading-[22px] text-white/80">
            Centralized hardware inventory, custody tracking, financial
            valuation, and physical stock opname across group entities.
          </p>
        </div>

        {/* Bottom Entity Pills & Quiet Footer */}
        <div className="relative z-10 flex flex-col gap-4 mt-6 lg:mt-0">
          <div
            className="flex flex-wrap items-center gap-2"
            aria-label="Supported corporate entities"
          >
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 border border-white/15 text-xs font-medium text-white tabular-nums">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#1BB17D]"
                aria-hidden="true"
              />
              RCI
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 border border-white/15 text-xs font-medium text-white tabular-nums">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#E51227]"
                aria-hidden="true"
              />
              GMD
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 border border-white/15 text-xs font-medium text-white tabular-nums">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#CED7E4]"
                aria-hidden="true"
              />
              GMC
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 border border-white/15 text-xs font-medium text-white tabular-nums">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#FECD45]"
                aria-hidden="true"
              />
              TEL
            </span>
          </div>
          <p className="text-xs font-medium text-white/75">
            Internal Corporate Access · Role-Based Governance
          </p>
        </div>
      </aside>

      {/* Right Auth Workspace (58% / 7 of 12 cols on desktop) */}
      <main className="lg:col-span-7 bg-[#F5F5F5] flex flex-col items-center justify-center px-4 py-10 sm:px-8 sm:py-12">
        <div className="w-full max-w-[420px] flex flex-col gap-4">
          {localModeBanner && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md bg-white border border-[#E5E5E5] text-xs text-[#525252]">
              <span>
                Local PostgreSQL dev mode active (cloud sign-in disabled).
              </span>
              {onReturnToWorkspace && (
                <button
                  type="button"
                  onClick={onReturnToWorkspace}
                  className="font-medium text-[#5B0017] hover:text-[#881237] whitespace-nowrap shrink-0"
                >
                  Open workspace
                </button>
              )}
            </div>
          )}

          {/* Auth Card */}
          <section
            className="bg-white border border-[#E5E5E5] rounded-[10px] p-6 sm:p-8 shadow-sm"
            aria-label="Authentication"
          >
            {/* VIEW 1: SIGN IN */}
            {mode === "SIGN_IN" && (
              <div>
                <header className="mb-6">
                  <h2 className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-[#171717]">
                    Sign in to your account
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-[18px] text-[#525252]">
                    Use your corporate email and password to continue.
                  </p>
                </header>

                {error && (
                  <div
                    className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-[#FFEDEB] border border-[#E51227]/20 text-[#930012]"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="text-[13px] leading-[18px]">{error}</span>
                  </div>
                )}

                {infoMessage && (
                  <div
                    className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-[#EBF9F4] border border-[#097350]/20 text-[#097350]"
                    role="status"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="text-[13px] leading-[18px]">
                      {infoMessage}
                    </span>
                  </div>
                )}

                <form
                  onSubmit={handleSignIn}
                  className="flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="signin-email"
                      className="text-[13px] leading-[18px] font-medium text-[#171717]"
                    >
                      Corporate email
                    </label>
                    <div className="relative flex items-center">
                      <Mail className="w-4 h-4 text-[#737373] absolute left-3 pointer-events-none" />
                      <input
                        id="signin-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[14px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="signin-password"
                        className="text-[13px] leading-[18px] font-medium text-[#171717]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode("FORGOT_PASSWORD")}
                        className="text-xs font-medium text-[#5B0017] hover:text-[#881237] focus:outline-none focus:underline rounded-sm transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-[#737373] absolute left-3 pointer-events-none" />
                      <input
                        id="signin-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-10 pl-9 pr-10 rounded-md bg-white border border-[#E5E5E5] text-[14px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 p-1 rounded text-[#737373] hover:text-[#171717] focus:outline-none focus:text-[#5B0017]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || cooldown}
                    className="mt-2 w-full h-10 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#5B0017] focus:ring-offset-2 transition-colors"
                  >
                    <span>{loading ? "Signing in..." : "Sign in"}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#F0F0F0]">
                  <p className="text-xs leading-[18px] text-[#737373]">
                    Accounts are provisioned by your Super Admin. Contact IT
                    Operations if you need access.
                  </p>
                </div>
              </div>
            )}

            {/* VIEW 2: FORGOT PASSWORD */}
            {mode === "FORGOT_PASSWORD" && (
              <div>
                <header className="mb-6">
                  <h2 className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-[#171717]">
                    Reset your password
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-[18px] text-[#525252]">
                    Enter your corporate email to receive a password recovery
                    link.
                  </p>
                </header>

                {error && (
                  <div
                    className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-[#FFEDEB] border border-[#E51227]/20 text-[#930012]"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="text-[13px] leading-[18px]">{error}</span>
                  </div>
                )}

                {infoMessage && (
                  <div
                    className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-[#EBF9F4] border border-[#097350]/20 text-[#097350]"
                    role="status"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="text-[13px] leading-[18px]">
                      {infoMessage}
                    </span>
                  </div>
                )}

                <form
                  onSubmit={handleForgotPassword}
                  className="flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="forgot-email"
                      className="text-[13px] leading-[18px] font-medium text-[#171717]"
                    >
                      Corporate email
                    </label>
                    <div className="relative flex items-center">
                      <Mail className="w-4 h-4 text-[#737373] absolute left-3 pointer-events-none" />
                      <input
                        id="forgot-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-10 pl-9 pr-3 rounded-md bg-white border border-[#E5E5E5] text-[14px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017] transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || cooldown}
                    className="mt-2 w-full h-10 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#5B0017] focus:ring-offset-2 transition-colors"
                  >
                    <span>
                      {loading ? "Sending..." : "Send recovery link"}
                    </span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#F0F0F0]">
                  <button
                    type="button"
                    onClick={() => switchMode("SIGN_IN")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B0017] hover:text-[#881237] focus:outline-none focus:underline rounded-sm transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to sign in</span>
                  </button>
                </div>
              </div>
            )}

            {/* VIEW 3: SET PASSWORD (Invite / Recovery link) */}
            {mode === "SET_PASSWORD" && (
              <div>
                <header className="mb-6">
                  <h2 className="text-[18px] leading-[24px] tracking-[-0.01em] font-semibold text-[#171717]">
                    {linkType === "invite"
                      ? "Set your password"
                      : "Create new password"}
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-[18px] text-[#525252]">
                    Create a new password for your ITAM corporate account.
                  </p>
                </header>

                {error && (
                  <div
                    className="mb-5 flex items-start gap-2.5 px-3.5 py-3 rounded-md bg-[#FFEDEB] border border-[#E51227]/20 text-[#930012]"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="text-[13px] leading-[18px]">{error}</span>
                  </div>
                )}

                <form
                  onSubmit={handleSetPassword}
                  className="flex flex-col gap-4"
                  noValidate
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="new-password"
                      className="text-[13px] leading-[18px] font-medium text-[#171717]"
                    >
                      New password
                    </label>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-[#737373] absolute left-3 pointer-events-none" />
                      <input
                        id="new-password"
                        name="new-password"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full h-10 pl-9 pr-10 rounded-md bg-white border border-[#E5E5E5] text-[14px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={
                          showNewPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 p-1 rounded text-[#737373] hover:text-[#171717] focus:outline-none focus:text-[#5B0017]"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <span className="text-xs text-[#737373] tabular-nums">
                      Minimum 8 characters required.
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="confirm-password"
                      className="text-[13px] leading-[18px] font-medium text-[#171717]"
                    >
                      Confirm password
                    </label>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-[#737373] absolute left-3 pointer-events-none" />
                      <input
                        id="confirm-password"
                        name="confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your new password"
                        className="w-full h-10 pl-9 pr-10 rounded-md bg-white border border-[#E5E5E5] text-[14px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#5B0017] focus:ring-1 focus:ring-[#5B0017] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 p-1 rounded text-[#737373] hover:text-[#171717] focus:outline-none focus:text-[#5B0017]"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-2 w-full h-10 px-4 rounded-md bg-[#5B0017] hover:bg-[#881237] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#5B0017] focus:ring-offset-2 transition-colors"
                  >
                    <span>
                      {loading ? "Saving..." : "Save password & continue"}
                    </span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[#F0F0F0]">
                  <button
                    type="button"
                    onClick={() => switchMode("SIGN_IN")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B0017] hover:text-[#881237] focus:outline-none focus:underline rounded-sm transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to sign in</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
