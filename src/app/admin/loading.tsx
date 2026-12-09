import { DirectorySkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the staff view loads: its outline (side bar, then the table panel). */
export default function Loading() {
  return (
    <ShellSkeleton>
      <DirectorySkeleton />
    </ShellSkeleton>
  );
}
