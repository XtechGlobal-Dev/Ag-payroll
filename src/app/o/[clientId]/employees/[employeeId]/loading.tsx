import { EmployeeSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While an employee's own page loads: its outline (side bar, header, the summary card, the tabs and the form). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <EmployeeSkeleton />
    </ShellSkeleton>
  );
}
