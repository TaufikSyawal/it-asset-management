"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon, type RcIconName } from "@/frontend/components/ui/Icon";

export type ToastVariant = "error" | "warning" | "success" | "info";

export interface ToastInput {
  variant: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  success: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    icon: RcIconName;
    iconWrap: string;
    role: "alert" | "status";
  }
> = {
  error: {
    icon: "circle-alert",
    iconWrap: "bg-[#FFEDEB] text-[#E51227]",
    role: "alert",
  },
  warning: {
    icon: "triangle-alert",
    iconWrap: "bg-[#FEF3C7] text-[#B45309]",
    role: "alert",
  },
  success: {
    icon: "circle-check",
    iconWrap: "bg-[#EBF9F4] text-[#097350]",
    role: "status",
  },
  info: {
    icon: "info",
    iconWrap: "bg-[#EEF2FC] text-[#3C61BE]",
    role: "status",
  },
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (input: ToastInput): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const duration =
        input.durationMs ?? (input.variant === "error" ? 7000 : 5000);

      setToasts((prev) => [...prev.slice(-4), { ...input, id }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    []
  );

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      dismissToast,
      error: (title, description) =>
        showToast({ variant: "error", title, description }),
      warning: (title, description) =>
        showToast({ variant: "warning", title, description }),
      success: (title, description) =>
        showToast({ variant: "success", title, description }),
      info: (title, description) =>
        showToast({ variant: "info", title, description }),
    }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {toasts.length > 0 && (
        <aside
          aria-label="Notification toasts"
          className="fixed top-4 right-4 z-[90] w-[calc(100vw-2rem)] max-w-[380px] flex flex-col gap-2.5 pointer-events-none"
        >
          {toasts.map((item) => {
            const style = VARIANT_STYLES[item.variant];
            return (
              <div
                key={item.id}
                role={style.role}
                className="pointer-events-auto bg-white border border-[#E5E5E5] rounded-lg shadow-lg p-4 flex items-start gap-3"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${style.iconWrap}`}
                >
                  <Icon name={style.icon} size="md" decorative />
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <p className="text-[13px] leading-[18px] font-semibold text-[#171717]">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="text-xs leading-[17px] text-[#525252] break-words">
                      {item.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  className="inline-flex items-center justify-center w-6 h-6 rounded text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717] transition-colors shrink-0"
                >
                  <Icon name="x" size="sm" decorative />
                </button>
              </div>
            );
          })}
        </aside>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
