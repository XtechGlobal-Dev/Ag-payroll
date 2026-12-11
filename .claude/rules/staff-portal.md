---
paths:
  - "src/components/staff/**"
  - "src/app/staff/**"
  - "src/app/staff-actions.ts"
  - "src/components/employees/PortalDialog.tsx"
  - "server/onboard/staff.ts"
  - "server/payroll/portal.ts"
  - "server/mail/portal-email.ts"
---

# The staff portal: an employee's own pages

- **User request 2026-12-11** ("build Xero Me too"): employees sign in to see their payslips and send in leave and timesheets. This is the one exception to "only firm staff sign in". The look is mine, not reviewed yet.
- **The way in** (`server/onboard/staff.ts`): `/staff/<business>/<employee>/<secret>`, public in `proxy.ts`. The firm invites (the Employees list's "Invite to staff portal", on the people ticked, or the employee's Details tab), and the link is shown once and emailed when email is set up. The first visit chooses a password; later ones ask for it. Five wrong tries lock it for 15 minutes. The sign-in is a signed cookie (12 hours, path `/staff`) tied to the link, so a new link or "Remove access" signs every browser out.
- **Only hashes are kept** (`Employee.rec.portal`), and they never go to a browser. The firm sees a status only (`portalStatusOf`).
- **Every change names the employee from the sign-in**, never from what the page sent (`applyPortal`). Leave is always sent for approval. They keep their own contact details; pay, tax, super and bank details are the firm's to change. They never see a TFN or a whole account number.
- **Pages** (`StaffPage.tsx`, `?tab=`): Payslips, Leave, Timesheets, My details, and To approve for someone whose Employment tab lets them approve. The screens are the firm's own with `self` (`RequestDialog`, `LeaveRow`, `SheetPage`), so a change to one changes both. Leaving a tab with unsaved hours or details asks first (`onDirty`).
- **To approve:** other people's requests and timesheets, unless those go to someone else (their default approver). Family violence leave is never shown to a workmate; the firm answers it.
- **Someone left out of pay runs, or whose job has ended,** sees their payslips and sends nothing in. An archived business takes nothing.
- Tests: `tests/portal.test.ts`.
