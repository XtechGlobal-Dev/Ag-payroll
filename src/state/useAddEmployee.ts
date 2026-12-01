"use client";

import { scrollToTop, usePayroll } from "./PayrollProvider";
import { addEmployee, nextNewEmployeeName } from "./transitions";

/** "+ Add employee": adds to the current pay run and opens step 1, or just adds when there is no run. */
export function useAddEmployee() {
  const { state, update, focusAfter, setGenOpen, showToast } = usePayroll();
  return () => {
    const name = nextNewEmployeeName(state);
    update(addEmployee);
    if (state.run) {
      setGenOpen(false);
      scrollToTop();
      focusAfter("e-name", true);
      showToast(`${name} added to this pay run. Fill in their details.`);
    } else {
      showToast(`${name} added. Generate a pay run to set up their pay.`);
    }
  };
}
