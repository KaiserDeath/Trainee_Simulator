# HRIS Technical Implementation Plan

> **Superseded for Dragon Talent.** The active plan is [Dragon Talent's PLAN.md](../../Dragon_Talent/PLAN.md).
> The architecture and cost estimates below are the original standalone proposal.

**Build the HRIS so every module can operate with AI disabled.** Use typed forms, versioned business rules, document templates, and a shared import pipeline for normal operations. Add AI to intake only when an unfamiliar spreadsheet, inconsistent legacy labels, or an unstructured document would otherwise require substantial manual work. AI produces reviewable proposals. The same deterministic validators and approval process govern every production write.

This is a standalone design. It assumes PostgreSQL, private object storage, background workers, and a first rollout in one legal entity and payroll jurisdiction. Confirm the contract families, payroll rules, retention periods, and migration volumes for that rollout. Treat the workload figures as proposed test targets.

## 1. Module-by-module decision matrix

| Module | Deterministic hard code | AI for mass reception and organization |
|---|---|---|
| **Empleados & Ficha** | Typed profile forms, stable employee IDs, identity crosswalks, effective-dated employment history, and document access. Match using a trusted source ID or a verified unique identifier. Route collisions to HR. | **Yes, for legacy intake.** Suggest mappings for unfamiliar spreadsheet headers and extract limited document metadata. Show possible owners and evidence for HR to resolve. Names and emails alone cannot authorize merges or employee-file attachments. |
| **Ingresos y Contratos** | Onboarding checklists, approver routing, start-date rules, contract and addendum generation, signature tracking, and termination workflows. Link addenda to the original agreement and preserve executed copies. | **Yes, for historical documents.** Classify unfamiliar PDFs and propose source-backed fields such as document type, dates, signatories, and compensation terms. HR confirms the fields and employee link. Activation, clause selection, and termination follow explicit rules and approvals. |
| **Organización** | Catalogs for cargos, departments, legal entities, and cost centers. Effective-date memberships and reporting lines. Check missing parents, self-reporting, and cycles across affected dates. Derive the org chart from approved assignments. | **Yes, for ambiguous legacy labels.** Suggest existing codes where exact matching, aliases, and string similarity leave ambiguity. Reuse approved mappings as deterministic aliases. Creating official entities and assigning managers require explicit approval. |
| **Tiempo y Asistencia** | Import punches by device event ID or approved source key. Apply calendar, timezone, schedule, swap, overtime, and leave rules. Preserve raw punches and record corrections separately. | **No in the initial release.** Use adapters for device exports and leave ledgers. Missing punches and ambiguous times require source correction or supervisor review because they affect pay. |
| **Planillas y Liquidaciones** | Version calculations by jurisdiction, entity, and effective date. Use decimal arithmetic and explicit rounding. Snapshot inputs and rules, reconcile pay components, lock closed periods, and use controlled adjustments for corrections. | **No.** Import balances through structured files and approved pay-code crosswalks. Archive legacy payslips as evidence. Balances, bank details, taxes, deductions, and payment instructions require verified inputs and payroll approval. |
| **Talento y Equipo** | Configure evaluation cycles, rubrics, reviewer assignment, permissions, publication, and score aggregation. Import typed historical scores and attach narratives as authored. | **No in the initial release.** Structured scores and reviewer metadata fit the shared importer. Evaluation scores and employment decisions remain with authorized reviewers and approved rubrics. |
| **Configuración** | Version and audit roles, permission scopes, catalogs, templates, validation schemas, and policy parameters. Keep rule logic in code, expose approved parameters as typed configuration, and require authorized publication for sensitive changes. | **No.** Access and downstream behavior require explicit rules and approval. Store approved spreadsheet mappings as governed import profiles. |

### Shared data model

Start with `person`, `employment`, `assignment`, `org_unit`, `position`, `contract`, and `document`. A person can have multiple employments over time or across legal entities. A rehire can reuse the person record while opening a new employment. Use internal IDs for relationships. Maintain a unique external-key mapping scoped by tenant, source system, source scope, and object type. Include the legal entity in the source scope where employee numbers are reused. Keep effective dates distinct from timestamps that record when edits occurred.

Define field ownership before enabling updates. A legacy export may own a historical hire date during migration while the live HRIS owns current contact details. Preserve omitted fields and require an explicit clear operation. Apply common domain validation to UI, API, and import writes. Enforce uniqueness, references, and applicable date overlaps in the database.

## 2. Automation for the 3–4 plantillas

### Generate new documents

Start with the actual templates HR uses. Employment contract, addendum, termination letter, and employment certificate are candidate families. Use an approved DOCX master where HR already edits in Word and render a PDF for review or delivery.

1. **Register the version.** Store family, entity or jurisdiction, language, effective window, file hash, allowed variables, required fields, and approver. Use `draft → approved → published → retired`. Keep published versions immutable. Choose a version by a rule for each document family, such as issuance date or employment effective date, and pin it when requested.
2. **Build a typed render input.** Resolve values such as `employee.legal_name`, `employment.start_date`, and `compensation.monthly_base` from approved records. Snapshot the values and source record revisions. Format dates, amounts, and addresses in code. Select optional sections using explicit conditions and preapproved text.
3. **Validate, render, and preview.** Reject unknown tokens, missing required values, unresolved placeholders, unsupported template features, and overlapping active versions in the same scope. Render in an isolated worker. Test optional sections, long names, accents, currencies, signature blocks, and page breaks.
4. **Issue and retain.** Give each request an idempotency key. Store the issued PDF, template version, input snapshot, renderer version, and output hash. Link signed artifacts and their evidence to the issued version. A failed render or signature callback leaves a retryable job. Issue or deliver after the configured approval. Corrections create linked revisions or amendments.

### Ingest historical documents

Preserve original bytes and their hash. First try a document manifest keyed by stable employee or employment ID, existing PDF text, known-layout parsing, and OCR for image-only pages. Use AI where reliable parsing still fails. Each proposed field carries a typed value, page reference, and supporting text or image region. Record missing or ambiguous fields as unresolved. Verify that evidence points to the source.

Show the original alongside proposed metadata. Require verification of the employee link and extracted contractual dates or amounts before promotion into structured history. HR can approve archival with partial metadata and resolve remaining fields later. Archival approval cannot activate a contract or change payroll.

## 3. Mass data reception pipeline

```text
Upload → Preflight → Parse with an approved profile
                         ↓ unresolved mappings or layouts
                    Generate bounded proposals
                         ↓
         Normalize → Validate → Stage and review → Approve revision
                         ↓
             Apply in batches → Reconcile → Release
```

### A. Upload and preflight

Create an `import_job` with tenant, legal entity, source system, dataset, import mode, and expected files. Support explicit `create`, `update`, and `archive` modes with field-level permissions. Offer downloadable CSV/XLSX templates, examples, allowed values, and a document manifest. Upload large files directly to private object storage through short-lived URLs.

Check checksums, file signatures, malware, and file, page, and decompression limits. Reject or quarantine encrypted, corrupted, and unsupported inputs with actionable reasons. Read spreadsheet cells without executing formulas, macros, or external references. Flag formula-backed fields with no reliable exported value. Require date, decimal, encoding, and timezone settings where ambiguous. Keep identifiers as strings to preserve leading zeros.

### B. Parse and route unresolved inputs

- **Known tabular source.** Stream rows through a versioned import profile. Apply approved column maps, locale conversions, lookup tables, and aliases. Use set-based joins to detect missing references and duplicates across the batch.
- **Unknown spreadsheet layout.** Group sheets by normalized header fingerprint. Ask AI once per distinct layout using headers and a small redacted sample. Constrain answers to known field IDs and supported transforms. A reviewer approves the mapping once. The parser applies it to every matching row. Save the mapping with its source and schema version.
- **Unfamiliar documents or labels.** Try text extraction, known layouts, and exact or fuzzy catalog lookups first. Send only selected pages, snippets, or distinct unresolved labels with bounded catalog candidates. Treat source content as untrusted. The extraction worker has no production write access or tool permissions. Schema-invalid and unsupported results go to the exception queue.

### C. Stage, validate, and approve

Use durable staging with explicit revisions.

| Table | Responsibility |
|---|---|
| `import_job`, `import_file` | Scope, uploader, state, checksums, object keys, and pinned parser, schema, and mapping versions. |
| `import_item` | Row or page, external key, typed candidate, field provenance, proposed operation, target ID and expected revision, and status. |
| `import_issue` | Item and field, machine-readable error code, severity, and resolution history. |
| `import_approval`, `import_apply_log` | Approved revision and manifest hash, reviewer, counts and control totals, item apply result, and restricted change history for recovery. |

Validate required fields, uniqueness, catalog membership, references, date intervals, currencies, units, and cross-row consistency. Treat conflicting duplicates as exceptions. Show source evidence, create/update diffs, conflicts, and blocked dependencies. Export errors with row or page references and spreadsheet-safe escaping. Reviewers can edit staging or supply a corrected file as a new revision. Changes invalidate the affected revision's approval.

HR approves employee and document data. Authorized payroll reviewers and Finance approve balances and cutover totals. Require a second approver where the business requires dual control for sensitive changes, such as bank details or opening balances. A partial release must identify exclusions, preserve dependencies, and include exclusions in reconciliation.

### D. Apply with bounded transactions and recoverable retries

Load normalized data into restricted staging with PostgreSQL `COPY`. Apply set-based writes keyed by approved external identity. Use `ON CONFLICT` for unique-key insert collisions and explicit target revision predicates and field-ownership checks for updates. [PostgreSQL COPY](https://www.postgresql.org/docs/current/sql-copy.html) · [PostgreSQL INSERT](https://www.postgresql.org/docs/current/sql-insert.html)

Apply in dependency order. Start with entities and catalogs, then people and employments, assignments and reporting lines, contracts and attachments, and module history. Keep dependent changes in the same atomic unit when they must become visible together. Stage payroll opening balances under an inactive dataset version and activate it as a unit after Finance signs off.

Record apply results and audit entries in the same transaction as production writes. Give each approved item a unique apply key. Serialize overlapping imports within the same scope and check live record revisions to detect concurrent edits. An exact retry resumes committed work without duplicate writes. Changes to the proposed value or target revision require fresh approval.

Keep invitations, pay actions, and signature requests behind explicit release actions. Enqueue external effects through a transactional outbox and pass a stable provider idempotency key where supported. Reconcile ambiguous provider responses before retrying.

| Failure | Expected behavior |
|---|---|
| Bad row, missing reference, ambiguous identity, or conflicting duplicate | Block the item and dependent records. Provide evidence and the repair needed. |
| Worker crash or database timeout | Resume from durable checkpoints and consult the apply log. Back off on transient errors and cap retries. |
| AI timeout, budget exhaustion, invalid output, or unreadable scan | Route unresolved items to manual review. Deterministic imports continue. |
| Live data changed since approval | Stop the affected update. Regenerate the diff against the current revision and obtain fresh approval. |
| Count or financial mismatch after apply | Hold release and reconcile to source control totals. Reverse eligible writes only where the recorded post-import revision still matches and dependencies permit. Use approved adjustments for posted payroll. |

### E. Bound cost, access, and throughput

Use a stateless API, private object storage, a durable queue, and workers with bounded concurrency. Limit parsing, OCR, model calls, and writes independently so scans cannot stall structured imports. As a starting load test, run **100,000 structured rows and a mixed queue of 10,000 historical pages** alongside routine HR traffic. Start with batches around 1,000 structured rows and tune using transaction time, locks, memory, and retry behavior.

Track queue age, throughput, rejections, unresolved identities, reviewer minutes, pages sent to the model, cost per approved document, and reconciliation differences. Model cost scales with unseen layouts, unresolved labels, and selected pages. Reuse approved maps. Where retention permits, cache extraction results by tenant, file hash, and extraction version. Enforce a page and spending cap per job.

Restrict raw files, extracts, staging, and audit by tenant, entity, and role. Encrypt storage and transport, redact logs and exports, and keep bank credentials, government IDs, and unrelated sensitive fields out of model requests. Define expiry and deletion for raw uploads, staging, extracts, and caches. Apply the appropriate records schedule to issued and historical documents.

## 4. Enterprise benchmark

| Platform | Documented practice | Design to adopt |
|---|---|---|
| **Rippling** | Guided or managed data setup, sandbox validation, and coordinated payroll go-live. Its switch guide describes parallel payroll and employee-level reconciliation. It also documents bulk onboarding invitations. | Add a dry run and signed cutover report. Release invitations through a bulk action after employee import approval. [Implementation](https://www.rippling.com/en-GB/implementation) · [Switch guide](https://www.rippling.com/blog/hr-system-switch-survival-guide) · [Bulk invitations](https://www.rippling.com/blog/september-2025-product-updates) |
| **Deel** | Scoped worker CSVs, row-level errors, and review before import. Its mass document upload uses a worker-based naming convention. | Provide entity-scoped templates, row-level reports, and a review summary. Use a manifest with stable employment IDs and review name and email matches. [Worker mass import](https://help.letsdeel.com/hc/en-gb/articles/26097685367441-How-to-Mass-Import-EOR-Employees) · [Bulk worker files](https://help.letsdeel.com/hc/en-gb/articles/38850232352017-Mass-Uploading-Files-Into-Worker-Profiles) |
| **BambooHR** | Templates by data category, staggered import during implementation, and specialist support. | Import by dependency, assign reviewers by dataset, and support resuming each dataset with its own error and reconciliation reports. [Migration guide](https://www.bamboohr.com/resources/assets/ebooks/easy-to-switch.pdf) · [Implementation FAQ](https://www.bamboohr.com/faq) |

## 5. Phased execution roadmap

| Phase | Build | Exit criteria |
|---|---|---|
| **1A · Core records and documents** | Establish identity and history, legal entities, cargos and reporting lines, scoped permissions, and audit. Implement onboarding, contracts, and offboarding. Publish the first approved plantillas. | HR can create a hire, process a rehire, issue an addendum, and close an employment. Approvers can trace documents to exact template versions and inputs. Authorization checks protect access and publication. |
| **1B · Structured intake and module rules** | Build upload, dry run, staging, approval, batch apply, and reconciliation. Add adapters for employee history, attachments, attendance and leave, talent records, and opening payroll data. Verify first-jurisdiction rules with owner-approved fixtures. | Exact replay creates zero duplicate writes. A interrupted import resumes from the last commit. Cover conflicting IDs, omitted fields and explicit clears, backdated org cycles, overnight shifts, overlapping leave, and closed periods. |
| **2 · AI-assisted mass migration** | Measure deterministic parsing and manual review on representative legacy files. Add mapping proposals, historical contract extraction, and catalog alias suggestions where the sample justifies them. | On a held-out reviewed sample, measure field accuracy, unresolved items, reviewer time, and cost per approval. Enable routes that reduce effort while meeting agreed accuracy and evidence requirements. Demonstrate a complete import with AI disabled. |
| **3 · Pilot and cutover** | Rehearse on a restricted production-like copy. Import one entity in waves. Agree on a source freeze or final delta watermark, validate the delta, and compare parallel payroll by employee, pay component, currency, and entity. | HR and Finance approve release. Source counts and totals reconcile, exclusions have owners, and all pay differences are explained. Prove recovery from a partial apply before invitations, signature dispatch, or live payroll. |

The first production milestone is **hire → approved contract PDF → employee file → auditable history**, backed by structured import with preview, approval, and safe retry.

## Appendix. AI and OCR budget for 100 employees

Planning estimates in USD, before tax, based on public prices checked on 2026-11-19. Charges depend on the legacy files and the amount of extraction they require.

| Scenario | Assumed workload | Estimated AI and OCR charges |
|---|---|---:|
| **Initial load, clean files** | 100 employees in supported CSV/XLSX files with employee-ID attachment manifests | **$0** |
| **Initial load, unfamiliar spreadsheets** | Five layouts with one model mapping per layout | **About $0.02** |
| **Initial load, mixed contracts** | 400 historical pages, 150 OCR pages, and 100 text extraction requests at 3,000 input and 500 billed output tokens each | **About $0.68** |
| **Initial load, scan-heavy archive** | 1,500 OCR pages and 500 text extraction requests at 6,000 input and 1,000 billed output tokens each | **About $6.75** |
| **Monthly, routine HR** | Profiles, payroll, attendance, leave, evaluations, and standard document generation | **$0/month** |
| **Monthly, occasional legacy intake** | 20 OCR pages and 10 text extraction requests at 3,000 input and 500 billed output tokens each | **About $0.08/month** |

Reference rates are $0.0015 per page for basic Textract OCR in US West (Oregon), and $0.75 per million input tokens and $4.50 per million output tokens for GPT-5.4 mini at standard text rates. Direct image analysis, premium parsing, and retries can increase the bill. [Amazon Textract pricing](https://aws.amazon.com/textract/pricing/) · [GPT-5.4 mini pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini)

Budget **$10 for initial AI and OCR usage** and **$0/month for routine HR**. A **$1/month allowance** can cover occasional legacy intake at the illustrative volume plus retries. Budget hosting, storage, e-signatures, implementation, and human review separately. As an illustration, reviewing 100 contracts at two minutes each requires 3 hours and 20 minutes.
