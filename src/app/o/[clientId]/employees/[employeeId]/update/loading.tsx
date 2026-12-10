import { ShellSkeleton, UpdateSkeleton } from "@/components/shell/Skeletons";

/** While the Update page loads: its outline. */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <UpdateSkeleton />
    </ShellSkeleton>
  );
}
