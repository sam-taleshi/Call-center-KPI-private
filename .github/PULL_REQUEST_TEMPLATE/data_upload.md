<!--
Monthly data upload PR. Use this template when adding or correcting a month of
data. For code changes, open a normal PR instead.
-->

## Monthly data upload

**Period:** `YYYY-MM`
**Source:** <!-- where the CSVs came from, e.g. "CRM export, pulled 2026-07-01" -->

### Checklist

- [ ] This PR touches **only** `data/periods/YYYY-MM/` (and, if correcting, an entry in `data/annotations.yml`). No app or engine files.
- [ ] The folder name matches the month inside the CSVs (`2026-07` ⇒ rows say `Jul`).
- [ ] `manager_report.csv` is present; `manager_retention.csv` is present if the month has retention data.
- [ ] Every manager alias in the files exists in `data/agents.yml` and is active for this period.
- [ ] The **validation check on this PR is green** (or `npm run validate:data` passed locally). If it is red, open it and read the first error line — it states Problem → Why → How to fix.
- [ ] No client PII: no names, phone numbers, emails, or raw client IDs — aliases and aggregates only.

### Correcting an already-merged month?

- [ ] I did **not** edit or delete a merged file. I added a `*.v2.csv` correction file.
- [ ] I added a matching `kind: correction` entry to `data/annotations.yml` for this period.

<!--
Separation of duties: the person who opens this PR is not the person who merges it.
Yasi reviews and merges; the engine scores. Do not merge your own upload.
-->
