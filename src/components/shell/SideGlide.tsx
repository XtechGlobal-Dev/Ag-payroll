"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/** A row's place inside the menu card. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * What the side bar keeps between pages. Every page draws its own side bar, and the loading outline draws one in
 * between, so the highlight's last place lives here: the next side bar starts its highlight there and slides on to
 * the open page's row. `left` is when it was left there: only a side bar drawn straight after picks it up, so a
 * place from some earlier page is never used. `staff` lets the loading outline keep the Admin row, so the rows
 * under it don't jump. `group` is the accordion the person opened by hand ("" for none), while the open page was in the accordion `in`.
 */
export const sideMemo: { box: Box | null; left: number; staff: boolean; group: { in: string; open: string } | null } = { box: null, left: 0, staff: false, group: null };
/** The accordion a side bar just drawn has open: the open page's (`inGroup`), unless they opened another or closed it there. */
export const groupStart = (inGroup: string): string => (sideMemo.group?.in === inGroup ? sideMemo.group.open : inGroup);
/** How long a place left behind counts (ms): one side bar goes and the next is drawn in the same moment. */
const HANDOVER = 1500;

const boxOf = (row: HTMLElement): Box => {
  let x = 0;
  let y = 0;
  // a row may sit in something that is placed itself, so add up to the menu card
  for (let el: HTMLElement | null = row; el && !el.classList.contains("side-body"); el = el.offsetParent as HTMLElement | null) {
    x += el.offsetLeft;
    y += el.offsetTop;
  }
  return { x, y, w: row.offsetWidth, h: row.offsetHeight };
};
const same = (a: Box | null, b: Box | null) => !!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;

/**
 * The open page's row. A page inside an open accordion has none: the list marks it itself, with its white pill. Folded
 * to icons the list isn't there, so the accordion's own row stands in for it.
 */
const activeRow = (body: HTMLElement): HTMLElement | null => {
  const row = [...body.querySelectorAll<HTMLElement>(".side-link.active")].find((x) => x.offsetParent && !x.closest(".side-sub"));
  if (row) return row;
  const head = body.querySelector<HTMLElement>(".side-link.in");
  const list = head?.parentElement?.querySelector<HTMLElement>(".side-sub");
  return head?.offsetParent && !list?.offsetParent ? head : null;
};

function put(el: HTMLElement, b: Box) {
  el.style.transform = `translate(${b.x}px,${b.y}px)`;
  el.style.width = `${b.w}px`;
  el.style.height = `${b.h}px`;
}

/** Puts it there at once, with no slide. */
function jump(el: HTMLElement, b: Box) {
  el.classList.add("snap");
  put(el, b);
  void el.offsetWidth; // the browser takes the place in before the slide is switched back on
  el.classList.remove("snap");
}

/**
 * The side bar menu's moving highlights (user request 2026-12-09: a modern animation). It draws two soft blocks behind
 * the rows of the menu card it sits in (`.side-body`):
 * - the open page's blue block, which slides to the next page's row with a spring instead of blinking from one row to
 *   the other. It also slides across a page change, from where the last side bar left it (`sideMemo`);
 * - a lighter block that follows the pointer from row to row.
 * The rows keep their own colours, so without this script (or before it runs) the menu looks as it did.
 *
 * `at` is the open row (a change slides to it); `rail` is the fold (a change moves the block with the layout); `open`
 * is which accordions are open (a closed one's row is highlighted; open, its list marks the page itself).
 */
export function SideGlide({ at, rail, open = "" }: { at: string; rail: boolean; open?: string }) {
  const pill = useRef<HTMLSpanElement>(null);
  const hover = useRef<HTMLSpanElement>(null);
  const goal = useRef<Box | null>(null);
  const first = useRef(true);

  // On for as long as this side bar is there; on the way out, note where the block is (it may be mid-slide).
  useLayoutEffect(() => {
    const el = pill.current;
    const body = el?.parentElement;
    if (!el || !body) return;
    body.classList.add("glide");
    return () => {
      if (el.classList.contains("on")) {
        const p = el.getBoundingClientRect();
        const b = body.getBoundingClientRect();
        sideMemo.box = p.width > 0 ? { x: p.left - b.left - body.clientLeft + body.scrollLeft, y: p.top - b.top - body.clientTop + body.scrollTop, w: p.width, h: p.height } : goal.current;
        sideMemo.left = performance.now();
      }
      body.classList.remove("glide");
    };
  }, []);

  // The open row changed (or this side bar has just been drawn): slide to it.
  useLayoutEffect(() => {
    const el = pill.current;
    const body = el?.parentElement;
    if (!el || !body) return;
    const row = activeRow(body);
    const to = row ? boxOf(row) : null;
    goal.current = to;
    if (!to) {
      el.classList.remove("on");
      return;
    }
    // the first row this side bar highlights: pick the block up where the last side bar left it
    const start = first.current;
    first.current = false;
    if (start) {
      const from = performance.now() - sideMemo.left < HANDOVER ? sideMemo.box : null;
      if (from && !same(from, to)) {
        jump(el, from);
        put(el, to);
      } else {
        jump(el, to);
      }
    } else if (el.classList.contains("on")) {
      put(el, to); // slides on from wherever it is
    } else {
      jump(el, to);
    }
    el.classList.add("on");
  }, [at, open]);

  // The layout moved under it (the fold, the window's size): stay on the row, frame by frame, with no slide of its own.
  useLayoutEffect(() => {
    const el = pill.current;
    const body = el?.parentElement;
    if (!el || !body) return;
    const follow = () => {
      const row = activeRow(body);
      const to = row ? boxOf(row) : null;
      if (!to) {
        goal.current = null;
        el.classList.remove("on");
        return;
      }
      if (same(to, goal.current)) return;
      goal.current = to;
      jump(el, to);
      el.classList.add("on");
      hover.current?.classList.remove("on");
    };
    let frame = 0;
    const until = performance.now() + 520; // the fold's own animation
    const tick = () => {
      follow();
      if (performance.now() < until) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const watch = new ResizeObserver(follow);
    watch.observe(body);
    // a section added to or taken from the menu moves the rows too
    const parts = new MutationObserver(follow);
    parts.observe(body, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      parts.disconnect();
    };
  }, [rail, open]);

  // The lighter block under the pointer: it appears on the row the pointer enters, then follows it from row to row.
  useEffect(() => {
    const el = hover.current;
    const body = el?.parentElement;
    if (!el || !body) return;
    const hide = () => el.classList.remove("on");
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const target = e.target as Element;
      // the accordion's list has its own highlight
      if (!target.closest(".side-nav") || target.closest(".side-sub")) return hide();
      const row = target.closest<HTMLElement>(".side-link");
      if (!row) return; // the gap between two rows: stay
      if (!row.matches("a, button") || row.classList.contains("active")) return hide();
      const b = boxOf(row);
      if (el.classList.contains("on")) put(el, b);
      else jump(el, b);
      el.classList.add("on");
    };
    body.addEventListener("pointerover", over);
    body.addEventListener("pointerleave", hide);
    body.addEventListener("click", hide);
    return () => {
      body.removeEventListener("pointerover", over);
      body.removeEventListener("pointerleave", hide);
      body.removeEventListener("click", hide);
    };
  }, []);

  return (
    <>
      <span ref={hover} className="side-glide hover" aria-hidden="true" />
      <span ref={pill} className="side-glide" aria-hidden="true" />
    </>
  );
}
