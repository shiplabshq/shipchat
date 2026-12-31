"use client";

import { createContext, useContext } from "react";
import { Toaster, toast as sonner } from "sonner";
import { useTheme } from "@/components/theme-provider";
import { reportClientError } from "@/lib/error-reporting";

type ToastType = "error" | "success" | "info";

interface ToastContextValue {
  toast: (type: ToastType, message: string, title?: string) => void;
}

const DURATION = 4500;

export function showToast(type: ToastType, message: string, title?: string) {
  if (type === "error") reportClientError(message, { component: "toast", severity: "warn" });
  sonner[type](title ?? message, {
    // The same toast reuses its id, so repeated errors don't stack up.
    id: JSON.stringify([type, title, message]),
    description: title ? message : undefined,
  });
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });
const VALUE: ToastContextValue = { toast: showToast };

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  return (
    <ToastContext.Provider value={VALUE}>
      {children}
      {/* Must stay above stacked modals (ModalContext starts at 10000). */}
      <Toaster
        position="top-center"
        // Sonner only supports light/dark/system; map our "dim" theme to dark.
        theme={resolvedTheme === "dim" ? "dark" : resolvedTheme}
        richColors
        duration={DURATION}
        style={{ zIndex: 2147483647, fontFamily: "inherit" }}
      />
    </ToastContext.Provider>
  );
}
