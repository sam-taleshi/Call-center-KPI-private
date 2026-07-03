# PLATFORM ARCHITECTURE — v1.2 AMENDMENTS

# Applies on top of v1.1. Source: second external design review (Gemini), adjudicated 2026-07-03.

# Convergent findings (calendar deletion, exports, median, sparklines, upload lineage) were already

# resolved in v1.1 — confidence upgraded, no change. This file contains only new deltas.

---

## A. Adjustments ledger (NEW — resolves retroactive reversals/chargebacks) \[was: blocker\]

Forex reality: deposits reverse and trades get disputed weeks after a period closes. Frozen period folders cannot absorb this; the ledger does.

- `data/adjustments/YYYY-MM.csv` — rows: `{ manager_alias, amount_usd (signed), origin_period, reason_code (chargeback|reversal|correction|other), note }`. Note field subject to the PII guard.  
- Adjustments apply to the CURRENT OPEN period's Retained Capital input only. Closed periods are never recomputed; /overview never moves.  
- Agent page renders adjustments explicitly inside the capital pillar drilldown: "Includes −$4,000 adjustment · chargeback originating May 2026 · \[note\]".  
- Validation: origin\_period must exist and be FINAL; unexplained rows (empty reason) are Errors.  
- Reports include an Adjustments section when any exist in the period.

## B. Agent lifecycle (NEW — resolves mid-period departure/reassignment)

- `data/agents.yml`: `{ alias, status: active|departed, start_period, end_period?, note }`.  
- Departed agents: excluded from Needs-Attention alerts and desk aggregates after end\_period; full history preserved and viewable; card moves to a collapsed "Former" group on /team.  
- Books inherited mid-period render an "inherited \[date\]" chip on the receiving agent's capital drilldown for that period (data permitting via client\_capital rows).  
- Precedent: the 2026-05-18 rename event (Mahya/Armin) is the known case this rule generalizes.

## C. Upload flow for non-technical administrators (REPLACES the git-centric guide)

- Primary flow: **GitHub web upload** — the uploader drags the period folder's files into `data/periods/YYYY-MM/` using GitHub's browser UI; GitHub auto-creates the branch and PR. No git knowledge, no local tooling required.  
- `reference/MONTHLY_UPLOAD_GUIDE.md` and the /data checklist are rewritten around this flow, with screenshots, written to the five-year-old standard.  
- Yasi-merge remains the approval gate; CI validation remains the merge gate. REJECTED alternative: a serverless PR-creation function (GitHub write-token in a Vercel function \= a tamper surface on a tamper-evidence system).  
- CI failure feedback: the PR comment (CI output) is the notification channel; the guide teaches "if the check is red, read the first error line — it states Problem → Why → How to fix."

## D. Drilldown translation layer (raw inputs must obey §0.3)

- A single mapping config translates every CSV column key to its plain label \+ ⓘ definition in all raw-input views ("Net Deposit (USD) — money in minus money out" over `net_deposit_usd`).  
- Raw-input tables get a text filter (client\_ref / month) — filter, not app-wide search.  
- Every raw-input view row carries: immutable badge \+ "from Upload \#N" \+ link to the exact source file at its merge commit on GitHub (the visible end of the audit rail).

## E. Redistribution transparency (Service Activity)

Where Service Activity is redistributed, the breakdown renders the actual math, not only a chip: "Service Activity has no data feed. Score \= (A \+ B \+ C) / 85 × 100\. Your redistributed score: 94.2."

## F. Chart accessibility \+ small-n hardening

- Recharts: series differentiated by shape/dash pattern in addition to color tokens (solid line \+ circles vs dashed \+ triangles); systemic-event markers are labeled shapes, not colored dots.  
- Low-frequency metrics (reactivation counts and similar): absolute count brackets (e.g., 0–1 Watch / 2+ On target), never MoM percentages.

## G. Rejected findings (recorded with cause — governance trail)

1. **Mid-quarter target override flag** — reintroduces the manipulation vector the quarterly freeze exists to kill; whoever controls "emergency" controls scores. Market shocks are handled by the systemic-event annotation (March mechanism); target changes apply next quarter only. FINAL.  
2. **Mid-month draft/pacing uploads** — doubles upload burden, injects preliminary-on-preliminary confusion into a monthly comp cycle. Revisit only on explicit team request after 2 live months.  
3. **strings.ts removal** — i18n retrofit is expensive; the seam costs one file. Kept.  
4. **Split/shared credit ingestion** — attribution splits belong upstream in the CRM manager field; documented as a known limitation in /help. Not built.  
5. **In-app dispute workflow** — skipped at this scale (both reviews concur); the drilldown \+ trust surface is the dispute-prevention mechanism.

## H. Sprint impact

- **T2-A additions:** adjustments-ledger schema \+ validation; `data/agents.yml` \+ lifecycle resolution in the loader; drilldown column-mapping config (data side).  
- **T2-B:** renders §D/§E/§F; /team Former group; inherited chips.  
- **T2-C:** rewritten upload guide (GitHub web flow, screenshots); adjustments section in reports.

