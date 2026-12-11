"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { announceToast, onOtherToast } from "@/lib/one-toast";

/** A short message at the foot of the window that goes away by itself. One shows at a time, whoever says it. */
export function useToast(): { say: (msg: string) => void; node: ReactNode } {
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const me = useRef({});
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => onOtherToast(me.current, () => setToast("")), []);
  const say = (msg: string) => {
    announceToast(me.current);
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 4500);
  };
  const node = toast
    ? createPortal(
        <div className="biz-toast" role="status">
          {toast}
        </div>,
        document.body,
      )
    : null;
  return { say, node };
}
