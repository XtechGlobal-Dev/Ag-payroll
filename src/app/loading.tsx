import { PageSkeleton, ShellSkeleton } from "@/components/shell/Skeletons";

/** While Payroll opens (`/` goes on to the last business): a business page's outline, since that is where it lands. */
export default function Loading() {
  return (
    <ShellSkeleton pages>
      <PageSkeleton />
    </ShellSkeleton>
  );
}
