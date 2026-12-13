# Dashboard clean-code review

Applied the clean-code-guard skill to the dashboard changes before committing. Refactors preserve request shapes, authorization outcomes, event order, and original V1 presentation. No database connection, migration deployment, or external delivery was performed.

## Refactors completed

1. `src/app/dashboard-v1/session-report/session-report.ts` — shares the V2 report controller; retains the V1 template and styles.
2. `src/app/dashboard-v1/field-visit-report/field-visit-report.ts` — shares the field-visit controller without overriding its behavior.
3. `src/app/dashboard-v1/lawyer-fees-contract/lawyer-fees-contract.ts` — shares contract persistence while preserving the original UI.
4. `src/app/layout-dashbord/dashboard-crud-page/dashboard-crud-page.ts` — separates list query construction, response mapping and failed-page state; gives sorting aliases one definition.
5. `src/app/shared/table/table.ts` — removes an empty time-format branch and unused arrays; names cell arguments by purpose.
6. `src/app/layout-dashbord/follow-up-report/follow-up-report.ts` — separates case/report loading, permission-aware hydration, saved state and attachment upload.
7. Backend `src/modules/follow-up-reports/follow-up-reports.service.ts` — centralizes author/manager permission checks and attachment scope checks.
8. Backend `src/modules/cases/case-access.middleware.ts` — separates identifier validation and report case resolution from assignment authorization.
9. Backend `src/modules/holidays/holidays.service.ts` — separates date validation, holiday windows, holiday overlap and booking conflict checks.
10. Backend `src/modules/cases/cases.service.ts` — removes an unused sorting variable without changing the existing unscheduled ordering.
11. Backend `src/modules/articles/articles.service.ts` — removes unused imports.
12. Backend `src/modules/services/services.service.ts` — removes an unused validation import.
13. `src/app/layout-dashbord/customers/customers.ts` — removes an unused translation dependency.
14. `src/app/layout-dashbord/menue/menue.ts` — removes an unused resize event argument.

Added regression coverage for server/legacy list loading, failure recovery and stale-response cancellation. Existing save/retry tests cover the shared V1/V2 controllers.

## Findings requiring separate behavior changes

- **Important — unscheduled case sorting:** `listUnscheduled` still returns creation-date ordering regardless of requested sorting. Implement an explicit allowed-field ordering policy and add a server sort test before advertising other sorts for this endpoint.
- **Important — customer date filters:** the list filters use a shape-only date regex; impossible calendar dates can normalize silently. Validate full calendar dates at the request boundary before constructing the Riyadh date range.
- **Important — holiday concurrency:** the holiday conflict check and booking creation are separate writes. Serialize competing booking/holiday operations under the same locking or transaction policy to prevent a concurrent write from bypassing conflict checks.

These findings were not silently bundled into the behavior-preserving refactors.

## Deployment and scope

- Added the missing migration for the customer identity fields already declared by the dashboard schema. All three dashboard migrations remain unapplied and are explicitly included despite the repository migration ignore rule.
- Existing public-upload changes, the production environment override and the root ignore-file change remain outside these dashboard commits.
- Private browser evidence remains local and uncommitted. The verification report records incomplete visual checks and live-flow limits.
- Existing unrelated test failures remain visible; no tests were skipped or weakened. No new dependency was added for the refactors.

clean-code-guard: 14 fixed, 3 flagged for author
