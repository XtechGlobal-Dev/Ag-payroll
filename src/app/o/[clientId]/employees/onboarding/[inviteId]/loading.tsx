import { NewEmployeeSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While an invite's Review page loads: the New employee form's outline. */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <NewEmployeeSkeleton />
    </ShellSkeleton>
  );
}
