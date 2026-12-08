import { formatAbn } from "@server/payroll";
import type { OrganisationListItem } from "@server/store/org-store";
import type { Stage } from "./business-stages";

/** The picture on a business's tile. */
export type BusinessIcon = "person" | "case" | "spray" | "food" | "child" | "flask";

/** One business as the list shows it. Built on the server, so dates read the same there and in the browser. */
export interface BusinessRow {
  id: string;
  name: string;
  /** The tile's picture, and which of the six tile colours it gets (steady per name). */
  icon: BusinessIcon;
  tone: number;
  /** Entity type, e.g. "Company" or "Sole trader", and state, e.g. "SA". Either can be empty. */
  entity: string;
  state: string;
  firm: string;
  abn: string;
  employees: number;
  stage: Stage;
  /** Under the stage: when the payroll was last saved, or what to do first. */
  note: string | null;
  archived: boolean;
  /** Label of the button that opens the pay run screen: what it does at this stage. */
  action: string;
  /** What the person does next; null when they can only look, or the gross pay is already confirmed. */
  next: string | null;
  /** The person may change this business (not view only, not archived): offers "Rename in Accountant Genie". */
  canEdit: boolean;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

function stageOf(o: OrganisationListItem): Stage {
  if (o.runStatus) return o.runStatus;
  return o.employees > 0 ? "employees" : "none";
}

/** A few trades get their own picture, from a word in the name; the rest get a person (sole trader) or a briefcase. */
const TRADES: [RegExp, BusinessIcon][] = [
  [/clean|laundr/i, "spray"],
  [/food|caf[eé]|coffee|restaurant|catering|bakery|kitchen/i, "food"],
  [/child|minder|kinder|day ?care/i, "child"],
  [/\btest\b|\blabs?\b|laborator/i, "flask"],
];

/** The button that opens the pay run screen, by stage; someone who can only look gets "View". */
const ACTION: Record<Stage, string> = { none: "Set up payroll", employees: "Start pay run", draft: "Continue pay run", gross: "Open pay run" };
const NEXT: Partial<Record<Stage, string>> = {
  none: "Next: add employees",
  employees: "Next: start the first pay run",
  draft: "Next: confirm gross pay",
};

/** A business's tile: its picture, and which of the six tile colours it gets (steady per name). Also used by the side bar's chooser. */
export function businessLook(o: { name: string; entityType: string | null }): { icon: BusinessIcon; tone: number } {
  const trade = TRADES.find(([word]) => word.test(o.name));
  const icon = trade ? trade[1] : /sole|individual/i.test(o.entityType ?? "") ? "person" : "case";
  return { icon, tone: [...o.name].reduce((n, c) => n + c.charCodeAt(0), 0) % 6 };
}

/** The small line under a business's name in the side bar's chooser: entity type and state, e.g. "Company · NSW". */
export function businessMeta(o: { entityType: string | null; state: string | null; archived: boolean }): string {
  if (o.archived) return "Archived";
  return [o.entityType ? sentence(o.entityType) : "", o.state ?? ""].filter(Boolean).join(" · ");
}

/** The tags beside a business's name in the page header: entity type, state, and "Archived" when it is. */
export function businessTags(o: { entityType: string | null; state: string | null; archived: boolean }): string[] {
  return [o.entityType ? sentence(o.entityType) : "", o.state ?? "", o.archived ? "Archived" : ""].filter(Boolean);
}

/** The businesses list's rows: name and ABN from Accountant Genie, payroll progress from Payroll. */
export function businessRows(items: OrganisationListItem[], { viewOnly = false }: { viewOnly?: boolean } = {}): BusinessRow[] {
  return items.map((o) => {
    const stage = stageOf(o);
    const locked = viewOnly || o.archived;
    return {
      id: o.id,
      name: o.name,
      ...businessLook(o),
      entity: o.entityType ? sentence(o.entityType) : "",
      state: o.state ?? "",
      firm: o.firmName,
      abn: formatAbn(o.abn),
      employees: o.employees,
      stage,
      note: o.updatedAt ? `Saved ${day(o.updatedAt)}` : stage === "none" && !locked ? "Add employees to start" : null,
      archived: o.archived,
      action: locked ? (stage === "none" || stage === "employees" ? "View payroll" : "View pay run") : ACTION[stage],
      next: locked ? null : (NEXT[stage] ?? null),
      canEdit: !locked,
    };
  });
}
