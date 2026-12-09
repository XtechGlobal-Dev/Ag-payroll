"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** The round "i". */
export function InfoMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="M12 11v6M12 7.2v.1" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

type Side = "right" | "top" | "bottom";

/**
 * The "i" beside a label, with a short note that shows on hover, on focus and on a tap (user request 2026-12-09:
 * the first version sat over the field above). The note opens beside the mark, on its right, with a small pointer
 * to it; where there is no room (a phone, a mark near the window's edge) it goes above, or below. It is drawn on
 * the page's top layer, so nothing clips it; it follows the mark when the page scrolls and goes away on Escape.
 */
export function Tip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ side: Side; top: number; left: number; at: number } | null>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // a pointer passing over the mark doesn't flash the note; the keyboard gets it at once
  const show = (now: boolean) => {
    clearTimeout(timer.current);
    if (now) setOpen(true);
    else timer.current = setTimeout(() => setOpen(true), 90);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
    setPos(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const m = mark.current?.getBoundingClientRect();
      const c = card.current;
      if (!m || !c) return;
      // scrolled off the screen: nothing to point at
      if (m.bottom < 0 || m.top > window.innerHeight) return hide();
      const w = c.offsetWidth;
      const h = c.offsetHeight;
      const gap = 9;
      const edge = 8;
      const midX = m.left + m.width / 2;
      const midY = m.top + m.height / 2;
      const within = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));
      if (m.right + gap + w <= window.innerWidth - edge) {
        const top = within(midY - h / 2, edge, window.innerHeight - h - edge);
        setPos({ side: "right", top, left: m.right + gap, at: within(midY - top, 10, h - 10) });
      } else {
        const left = within(midX - w / 2, edge, window.innerWidth - w - edge);
        const above = m.top - gap - h >= edge;
        setPos({ side: above ? "top" : "bottom", top: above ? m.top - gap - h : m.bottom + gap, left, at: within(midX - left, 10, w - 10) });
      }
    };
    place();
    // it follows the mark: Tab to a mark below the fold scrolls the page as the note opens
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && hide();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={mark} className="tip" tabIndex={0} role="note" aria-label={text} onMouseEnter={() => show(false)} onMouseLeave={hide} onFocus={() => show(true)} onBlur={hide}>
      <InfoMark />
      {open &&
        createPortal(
          // the mark's own label already says the words, so the drawn note is for the eye only
          <span ref={card} className="tip-pop" data-side={pos?.side} aria-hidden="true" style={pos ? ({ top: pos.top, left: pos.left, "--tip-at": `${pos.at}px` } as React.CSSProperties) : { top: 0, left: 0, visibility: "hidden" }}>
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}
