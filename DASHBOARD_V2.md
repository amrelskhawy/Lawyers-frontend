# Dashboard V2 implementation notes

The preview is available under `/dashboard/v2`; the existing dashboard stays under `/dashboard/content`. The switch preserves the current screen, query parameters and fragment. V1 uses a separately lazy-loaded copy of the original committed dashboard screens under `src/app/dashboard-v1`, preserving its original authentication and role guards. V2 retains the newer screen implementations and guards. There is no automatic opt-in or saved redirect preference.

Design source: [Saad Alnoqami](https://www.figma.com/design/kLAWpabU8TUAVatAlVAsWT/Saad-Alnoqami?node-id=289-35151). The implementation uses the supplied IBM Plex Sans Arabic fonts, existing dashboard illustrations/icons, and original metric/customer assets exported from Figma.

V1 retains the original sidebar, drawer/header, landing page, forms and lists. The Figma theme applies only inside `.dashboard-v2`; the plain `/dashboard` URL redirects to V1. The sole new V1 shell element is the optional preview link.

## Screen coverage

| Area | Code delivered |
| --- | --- |
| Shell and overview | Preview switch, return link, sidebar links, account menu, role-aware overview data and localized labels. |
| Customers and users | Existing forms/detail flows integrated into preview routing; dedicated mobile cards with real counts and permission-aware actions. |
| Cases and unscheduled cases | Existing case/edit/assignment/report/payment flows retained; dedicated mobile cards with team, status and session details. |
| Case file | Report tabs, manual periodic follow-ups, attachments and batched contract payment history. Receptionist restrictions reflected in requests and actions. |
| Periodic follow-up reports | New create/edit/read-only form, image attachment validation, live preview, PDF download/print and existing delivery channels. |
| Calendars | Existing Hijri case day/week/month/year views; new bounded booking day/week/month/year views, search, status filters and existing booking dialogs. |
| Tasks | Real scoped summary cards, status/priority filters, paginated searches and sorting. |
| Holidays and contracts | Real summary cards, existing form/detail flows, booking-block toggle and conflict validation. |
| Documents, finances, services, articles, news, activity and campaigns | Existing functional routes retained in the V2 route tree, shared table/form/overlay treatments and localization updates. Exact screen-by-screen visual conformance remains unverified. |

Shared table work includes cancellable/debounced searches, server sort parameters, mobile selection, custom mobile templates, and a load-error retry state. Custom card actions receive the same delete callback as desktop rows.

## Design decisions

- Missing error/loading states use existing translated messages and the dashboard palette.
- Non-editable follow-up reports show a disabled form while retaining permitted PDF/read operations.
- Mobile operational actions remain available alongside the Figma view-case link.
- English direction follows the application document direction. Report document templates retain their original Arabic layout.
- The optional `dashboard` Angular configuration uses a relative API path and local proxy. It does not contain a database URL.

## Verification

Production compilation and six focused navigation/calendar tests pass. The full existing frontend suite reports nine failures involving missing Zone.js test setup. See `docs/dashboard-clean-code-review.md` for the review findings and behavior-preserving refactors. Existing Sass deprecations and bundle warnings remain visible.

No database connection or authenticated live-flow verification was performed after the code-only instruction. No complete screenshot comparison was performed. Remaining work includes screenshot verification of every desktop/mobile frame and overlay, complete dynamic-string localization review, and authenticated integration checks. This document does not certify 100% visual fidelity or completion of every Figma flow.

The repositories already contained substantial related uncommitted work. That work was preserved. No changes were pushed.
