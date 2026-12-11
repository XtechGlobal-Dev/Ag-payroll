import { OnboardSkeleton } from "@/components/shell/Skeletons";

/** While an employee's page loads: its outline (no side bar: they are not signed in). */
export default function Loading() {
  return <OnboardSkeleton />;
}
