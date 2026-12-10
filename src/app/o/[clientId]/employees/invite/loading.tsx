import { InviteSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While the self-onboarding invite loads: its outline (side bar, header, the title and the form's sections). */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <InviteSkeleton />
    </ShellSkeleton>
  );
}
