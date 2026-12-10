/**
 * One note at the foot of the window at a time (2026-12-10). The Employees page and its header buttons each keep
 * their own note, drawn in the same place, so two could sit on top of each other. A part calls `announceToast`
 * when it shows its note, and hides it when another part announces one (`onOtherToast`).
 */
const EVENT = "agp-toast";

/** `owner` is any object the part keeps for its lifetime (a ref's value). */
export function announceToast(owner: object): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: owner }));
}

/** Calls `hide` when another part shows its note. Returns the function that stops listening. */
export function onOtherToast(owner: object, hide: () => void): () => void {
  const onToast = (e: Event) => {
    if ((e as CustomEvent<object>).detail !== owner) hide();
  };
  window.addEventListener(EVENT, onToast);
  return () => window.removeEventListener(EVENT, onToast);
}
