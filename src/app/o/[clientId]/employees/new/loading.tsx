import { NewEmployeeSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the New employee page loads: its outline (side bar, header, the title and the Personal details form). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <NewEmployeeSkeleton />
    </ShellSkeleton>
  );
}
