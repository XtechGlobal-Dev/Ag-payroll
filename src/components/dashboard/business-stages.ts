/**
 * How far a business's payroll has got. The three steps after "Not set up" are a real sequence, so the list
 * draws them as a three-part track (`done` parts filled). Kept apart from the row builder so the browser
 * gets only this.
 */
export const STAGES = [
  { key: "none", label: "Not set up", done: 0 },
  { key: "employees", label: "Employees added", done: 1 },
  { key: "draft", label: "Pay run in draft", done: 2 },
  { key: "gross", label: "Gross pay confirmed", done: 3 },
] as const;

export type Stage = (typeof STAGES)[number]["key"];
