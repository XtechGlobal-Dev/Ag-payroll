import { ImportSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the Import employees page loads: its outline (side bar, header, the title with the steps, the upload card). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <ImportSkeleton />
    </ShellSkeleton>
  );
}
