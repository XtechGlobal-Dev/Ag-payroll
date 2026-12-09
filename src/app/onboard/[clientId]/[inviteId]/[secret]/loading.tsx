import { OnboardSkeleton } from "@/components/shell/Skeletons";

/** While an invited person's page loads: its outline (no side bar: they are not signed in). */
export default function Loading() {
  return <OnboardSkeleton />;
}
