# P5 batch 22 — acceptance candidate and requirements traceability

Source: Zoho_Clone_AI_Master_Roadmap_ExpressJS_FINAL(2).pdf, pages 40–50 (all 27 execution cards). Exit: end-to-end lead-to-closed-deal workflow, reports, import/export and tests. Owner must test sample workflows and approve stage/field terminology. Definition of done also requires approved code/docs, actual evidence, no critical tenant/security defect, closed progress entry. **NO_GO** for formal release and P6 authorization.

Verified base: draft PR #180, commit 4483b0be77f8febcb0e20fb45cc310512ea7f293, run 46187460706, job 141110463843. All four required checks succeeded. Evidence labels below refer to observed P5_*_PASS markers from that job, not claimed new Batch 22 execution. Batch 22 CI must be checked at its own exact head; no success inferred from the base.

## Review of 27 original subphases
All remain formally OPEN. Synthetic implementation and successful baseline regression do not establish production readiness or official completion. This is a conservative code/evidence gap review, not a substitute for the formal 727-case acceptance matrix.

| ID | Roadmap feature | Base synthetic evidence | Implemented scope including candidate changes | Remaining gap |
|---|---|---|---|---|
| P5.01 | CRM app settings and navigation | SETTINGS | Locale, current default pipeline, scoped admin UI | P4 shell, locale applied consistently, editable default pipeline |
| P5.02 | Lead create and edit | LEAD_CREATE_LIST; LEAD_EDIT_SEARCH_STAGE | Persisted lead, validation, revision and tenant checks | Full name/source catalog and distinct create/update grants in production |
| P5.03 | Lead import from CSV | INTAKE; new exit journey pending | Bounded mapped CSV, row receipts, explicit import grant added | Arbitrary mapping, P7 worker and scale |
| P5.04 | Lead capture from public webform | INTAKE | Local token, consent, origin/honeypot, exact replay | Embeddable live provisioning, rate limits, P7 email/events |
| P5.05 | Lead source and attribution | RULES | Original/latest source and history | Source report and configurable taxonomy, marketing |
| P5.06 | Lead assignment rules | LEAD_ASSIGNMENT_REVIEW; RULES | Team eligibility, priority/fallback preview, audited manual confirmation | Round-robin, automatic workflow, rule-bound execution |
| P5.07 | Lead statuses and qualification | LEAD_EDIT_SEARCH_STAGE; RULES | Guarded status history and reason route | Legacy transition reason enforcement |
| P5.08 | Lead scoring rules | RULES | Configurable deterministic points and breakdown | Stored score projections, analytics/AI |
| P5.09 | Account CRUD and directory | ACCOUNTS | Tenant-scoped create/edit/list/search | Full name normalization, removal lifecycle |
| P5.10 | Account parent-child hierarchy | SETTINGS | Scoped parent picker, cycle prevention | Recursive reporting, deeper tree UI |
| P5.11 | Contacts CRUD and relationships | CONTACTS | Scoped account links and contact edits | Multi-account association model, email/support integration, deletion lifecycle |
| P5.12 | Lead conversion transaction | CONVERSION; new exit journey pending | Atomic create account/contact/deal, rollback and exact replay | Link-existing conversion and duplicate matching wizard breadth |
| P5.13 | Pipeline definition | PIPELINES | Tenant configurable stages and in-use locking | Default switching, archive lifecycle, ordering across pipelines |
| P5.14 | Deal stage definition | PIPELINES | Ordered outcomes and guarded referenced stages | Stage probabilities, migration and forecast integration |
| P5.15 | Deal CRUD and amount | DEALS | Exact cents and scoped links, create/edit | Currency options, deal items, expected dates integrated into CRUD |
| P5.16 | Deal Kanban and stage moves | SALES_BOARD; DEALS | Keyboard/drag moves, concurrency and history | Automation integration and rejected-action audit |
| P5.17 | Deal notes and activity history | ACTIVITIES | Scoped deal-linked notes/tasks | Pinned notes, attachments, polymorphic record relationships, P4 file/mail |
| P5.18 | Tasks, reminders and follow-ups | FOLLOWUPS | Persisted dates, due reminders, completion | P7 notification worker, timezones, escalation and full assignee workflow |
| P5.19 | Meeting and call activity log | ACCESS; ACTIVITIES | Manual duration/outcome and deal attachment | Calendar/telephony, editing metadata |
| P5.20 | Email logging and templates | MAIL | Personal templates and immutable deal email logs | Send action, consent/provider scopes, provider adapters |
| P5.21 | Customer lifecycle and onboarding handoff | HANDOFF; new exit journey pending | Idempotent won-deal checklist; account-specific route added | Account-wide customer lifecycle aggregation, customer-success roles, P8/P9 events |
| P5.22 | CRM search and saved views | SEARCH | Scoped prefix search, paging and personal views | Advanced filters, view deletion/sharing and P11 |
| P5.23 | CRM reporting and forecast | FORECAST; new exit journey pending | Scoped period metrics and exact money | Report-viewer grant, org timezone, probabilities per stage, P11 |
| P5.24 | CRM duplicate detection and merge | DUPLICATE | Exact contact match, manager preview, audited deal relink | All entities, conflict selection, conversion reconciliation, target edit, persistent dedupe matches |
| P5.25 | CRM export and bulk actions | EXPORT_BULK; new exit journey pending | Explicit grants, scoped export re-read, bounded atomic lead changes | P7 workers/files, larger exports and all entities, quota reset |
| P5.26 | CRM field customization | SETTINGS | Boolean/integer account values with fixture entitlement | P6 entitlement, type migrations, arbitrary fields/layouts and all forms |
| P5.27 | CRM permissions and audit review | ACCESS | Own/team/shared detail, immutable ACL audit, revalidate recipient added | Unified ACL across records/search/export, dedicated CRM admin, P4 production policies |

## Five Batch 22 tasks
106: Added a single real HTTP/database/browser scenario starting with the previously imported lead, guarded qualification, atomic conversion and replay, exact cents, default pipeline progression, won report delta, one handoff and completion, scoped export and revocation. New scenario not counted passed until exact-head CI.
107: Reviewed all 27 execution cards against baseline implementation and observed smoke markers; documented gaps above.
108: Enforced explicit per-actor Sales.import grant on both import creation/replay and retrieval; strengthened current recipient eligibility on shared detail; added scoped paginated GET /crm/accounts/:accountId/onboarding and account filter on the handoff workspace. No grant UI or live activation.
109: Added negative permission tests, foreign account denial, report reconciliation and browser account checklist verification; existing isolation and all prior regressions retained. CI must execute all four jobs. No weakening of test assertions or release gates.
110: This report preserves original acceptance conditions, evidence, remaining gaps and NO_GO. Formal P5 exit is not approved by a synthetic run alone. No P6 work without separate authorization.

## Remaining essential release blockers
- Product integration: fixture-only CRM routes and databases; P4 shell/auth/production tenancy and file service must be integrated and verified before launch.
- Functional scope: resolve gaps in table, particularly import/export workers, record sharing across all authorized views, required qualification reasons, conversion link-existing, attachments, and owner-facing workflow approval. Some integrations depend on P6/P7/P8/P9/P11; owner must explicitly approve sequencing/deferment. Do not silently waive.
- Formal acceptance remains 0/727 unless separately executed and traceably mapped; all 10 gates, 14 risks and 12 unresolved decisions remain open. No production data, migration, merge, deployment or paid resources.
- Readiness recommendation: complete the planned synthetic cycle after green CI, then present outstanding essential gap remediation and owner acceptance; do not claim sellable CRM or start P6.
