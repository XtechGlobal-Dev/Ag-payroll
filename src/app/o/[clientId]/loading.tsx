import { PageSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While a business's home, employees or pay runs page loads: its outline (side bar with its pages, header, table). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <PageSkeleton />
    </ShellSkeleton>
  );
}
