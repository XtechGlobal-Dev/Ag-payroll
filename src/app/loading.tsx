import { DirectorySkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the businesses page or the staff view loads: its outline (side bar, masthead, tabs, table). */
export default function Loading() {
  return (
    <ShellSkeleton>
      <DirectorySkeleton />
    </ShellSkeleton>
  );
}
