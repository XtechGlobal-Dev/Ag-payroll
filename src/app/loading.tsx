import { PageOutline, ShellSkeleton } from "@/components/shell/Skeletons";

/** While Payroll opens, or another business does: the side bar's outline and the page's (`/` lands on an Overview). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <PageOutline />
    </ShellSkeleton>
  );
}
