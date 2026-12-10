import { PayRatesSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the Update pay rates page loads: its outline (side bar, header, the title with the steps, the awards). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <PayRatesSkeleton />
    </ShellSkeleton>
  );
}
