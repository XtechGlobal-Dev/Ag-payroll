"use client";

import { useState } from "react";
import { defaultState } from "@server/payroll";
import { resetPayrun } from "@/lib/api";
import { usePayroll } from "./PayrollProvider";

/** Two-click "Reset sample data" button, as in the artifact. */
export function useResetSampleData() {
  const { replace, companyId } = usePayroll();
  const [armed, setArmed] = useState(false);
  return {
    label: armed ? "Click again to reset" : "Reset sample data",
    onClick: () => {
      if (!armed) {
        setArmed(true);
        return;
      }
      setArmed(false);
      replace(defaultState());
      resetPayrun(companyId).catch((err) => console.error(err));
    },
  };
}
