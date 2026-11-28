"use client";

import { cn } from "@/lib/utils";
import { CheckCircle2, TriangleAlert, Info } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; message: string; kind: ToastKind };

const ToastContext = createContext<{
  toast: (message: string, kind?: ToastKind) => void;
}>({ toast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const toast = useCallback((message: string, kind: ToastKind = "success") => {
    const id = ++counter.current;
    setItems((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-6 left-1/2 z-[70] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex w-fit max-w-full items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs shadow-[0_18px_40px_-20px_rgba(28,23,18,0.55)] animate-fade-up",
              item.kind === "error"
                ? "border-cinnabar/25 bg-[#fdf1ec] text-cinnabar-dark"
                : item.kind === "info"
                  ? "border-line bg-card text-ink-soft"
                  : "border-jade/25 bg-[#eef4ef] text-jade"
            )}
          >
            {item.kind === "error" ? (
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
            ) : item.kind === "info" ? (
              <Info className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="leading-relaxed">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
