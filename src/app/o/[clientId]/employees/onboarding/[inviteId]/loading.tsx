import { ReviewSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While an invite's Review page loads: its outline. */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <ReviewSkeleton />
    </ShellSkeleton>
  );
}
