# OPO Retention Performance Platform — Architecture & Design Spec (v1)

# "Financial performance review \+ team management system"

# Owner: Yasi (COO) · Users: desk manager \+ agents (\~6 people) · Stack: Next.js / Vercel / file-based data via PR

---

## 0\. Design philosophy (the rules every screen obeys)

1. **One glance \= one truth.** Every screen answers exactly one question. Dashboard: "How is the desk doing?" Agent page: "How is this person doing and what should they do next?" Reports: "What do I send TJ?"  
2. **Traffic-light everywhere, never color alone.** Green/amber/red semantics are consistent across the entire platform, always paired with an icon \+ word (✓ On target / ⚠ Watch / ✕ Action needed) so color-blind users and printouts survive.  
3. **Plain words first, jargon second.** Every metric shows a human label with the technical term beneath: "Money kept for clients" over "Retained Capital /40". A persistent ⓘ on every metric opens a one-sentence plain-language definition. There is a Glossary page; every ⓘ deep-links to it.  
4. **The system prevents mistakes instead of reporting them.** No free-text where a picker works. No destructive action without a confirm that states the consequence in plain words. Anything ambiguous is disabled with a tooltip explaining why, never silently hidden.  
5. **Every screen states its data freshness.** A persistent chip: "Data through June 2026 · uploaded Jul 1". A system that silently shows stale numbers is how trust dies.  
6. **Every number is auditable.** Click any score → see the pillar breakdown → see the raw inputs → see which upload they came from. Three clicks from any figure to its source.  
7. **Back is always safe.** Breadcrumbs on every page (Home / Team / Lida / March). Browser back always works. No modal traps.  
8. **The frozen H1 record stays frozen.** /overview remains the immutable statement of record, guarded by hash pins. The platform links to it as "H1 Archive."

---

## 1\. Information architecture (the sitemap)

```
/                    → Dashboard (desk-level, "today's truth")
/team                → Team grid (agent cards)
/team/[alias]        → Agent detail (trend, pillars, payout, flags, next actions)
/reports             → Report builder + export center
/data                → Data health: uploads, freshness, validation history, audit log
/targets             → Current targets (frozen-per-quarter indicator), history
/calendar            → Month/quarter picker view; systemic-event annotations (e.g., March)
/glossary            → Every term, plain language, with formulas shown optionally
/h2                  → H2 forward lab (existing; payout preview until authorized)
/overview            → FROZEN H1 record (existing; linked as "H1 Archive")
```

Global shell: left sidebar with these 8 items \+ the freshness chip \+ a global month selector (top-right) that filters every screen consistently. Selected period persists across navigation.

---

## 2\. Screen-by-screen specification

### 2.1 Dashboard `/`

**Question it answers: "How is the desk doing right now, and what needs my attention?"**

- **Hero strip — 4 desk KPIs** (for the selected period): Desk score (avg), Capital retained vs target, Client retention %, Bonus cost this period vs bounded max. Each: big number, MoM delta arrow, traffic-light chip.  
- **"Needs attention" panel** (the manager's queue, auto-generated, rule-based):  
  - Agent below score 70 this month → red card  
  - Any pillar that dropped \>20% MoM for any agent → amber card  
  - Unreviewed risk/conduct badges → amber card  
  - Data stale \>35 days → red banner Each card has ONE button: "View \[agent\] →" or "Review flag →". Empty state: "Nothing needs attention. Desk is healthy." with a green check illustration.  
- **Desk trend chart:** monthly avg score, last 6 periods, line chart with the systemic-event months (March) marked with a labeled dot.  
- **Bonus cost panel:** this period's total, vs the mathematical max (the bounded-cost story), tiny bar.

### 2.2 Team `/team`

**Question: "Who is performing, who needs help?"**

- Grid of agent cards, sorted by score (toggle: sort by name / score / trend).  
- Card contents: alias, photo placeholder/initial, final score (big), sparkline (6 months), pillar mini-bars (4 tiny horizontal bars), traffic-light chip, flags count if any, "since \[start month\]" for new hires.  
- Search box (fuzzy, by alias) \+ filter chips: All / Needs attention / New hires / Flagged.  
- **Anti-gaming rule (SOT):** this view is the MANAGER view. A future auth sprint adds agent self-view (own data only). Until auth exists, the platform is manager-facing; note this in the header ("Manager view").

### 2.3 Agent detail `/team/[alias]`

**Question: "How is this person doing, why, and what's the next move?"**

- Header: alias, tenure, salary band (optional display toggle — default OFF), current score \+ trend arrow, period selector honored.  
- **Pillar breakdown:** 4 horizontal bars (Retained Capital /40, Client Retention /30, Reactivation /15, Service Activity /15-or-redistributed), each with: plain label, value, target line, MoM delta, ⓘ definition. Redistributed Service Activity shows the "no feed" chip exactly as /h2 does.  
- **Monthly history table:** the per-month pillar table (like /overview's) with systemic-event footnotes.  
- **Payout panel:** this period's bonus (back-pay linear or H2 progressive per active config), YTD total, and "how this was calculated" expandable walkthrough in plain words: "Score 80.1 × 15% ceiling × $1,600 salary \= $192.24".  
- **Flags panel:** conduct/risk badges with type, severity, substantiated status, review state. Platform complaints visibly labeled "Platform issue — does not affect score."  
- **NEXT ACTIONS panel (the coaching layer — rule-based, deterministic, no AI):**  
  - Retention pillar lowest → "Review this month's churned clients with \[alias\]; schedule a save-call review."  
  - Reactivation lowest → "Assign dormant-client call block; target: \[gap to target\] reactivations."  
  - Capital below target with retention healthy → "Book composition review — retention is fine, deposits are light."  
  - Score \>90 across the board → "On track. Consider for peer-mentoring role." Each action has an "owner" (manager/agent) and a suggested timing ("this week" / "before month-end"). These are suggestions rendered from explicit rules in config — every rule inspectable on the Glossary page. No black boxes in a comp system.

### 2.4 Reports `/reports`

**Question: "What do I send TJ / keep for the record?"**

- **Report builder:** pick period (month/quarter/H1/custom range via calendar) \+ pick scope (desk / single agent) → live preview.  
- Report contents: KPI summary, per-agent table, trend chart, flags summary, bonus cost vs bound, data-lineage footer ("Computed from uploads X, Y on dates...").  
- **Export buttons:** CSV (raw table), Print/PDF (print stylesheet — the browser's print-to-PDF is the mechanism; a clean print CSS is the feature), copy-as-Markdown (for pasting into chat/email).  
- Saved reports list (file-based: exported reports logged in the audit trail).

### 2.5 Data `/data`

**Question: "Is the data current, valid, and untampered?"**

- Upload history table: period covered, files, who opened the PR, merge date, validation result.  
- **Validation report per upload:** row counts, alias matches, months covered, PII scan result, schema check — the ingestion pipeline's output rendered for humans.  
- Data freshness status (the source of the global chip).  
- **Audit log:** every config change (targets, flags, curve, cap) with date and PR reference. Append-only by construction (it's git history, rendered).  
- "How to upload" guide: the 3-step monthly process for Ares, written for a five-year-old: 1\) Get the export. 2\) Drop files into the PR template. 3\) Yasi reviews and merges. With screenshots.

### 2.6 Targets `/targets`

**Question: "What are we measuring against, and can I trust it hasn't moved?"**

- Current quarter's targets with a lock icon \+ "Frozen until \[quarter end\]" — the anti-gaming freeze made visible.  
- Next quarter's proposed targets (editable via PR only; page explains the process).  
- Target history table: what changed, when, why (commit-linked).

### 2.7 Calendar `/calendar`

**Question: "What happened when?"**

- Month grid across the year: each month chip shows desk avg score \+ data status (loaded / missing / systemic event).  
- Click a month → sets the global period selector and returns you to Dashboard.  
- **Systemic-event annotation:** months like March 2026 carry a labeled marker; annotations are config-managed (PR) with a required plain-language explanation shown wherever that month appears.

### 2.8 Glossary `/glossary`

- Every metric: plain definition (one sentence), the formula (expandable), which screen shows it, worked example with real-shaped numbers.  
- Every coaching rule: trigger condition \+ suggested action, verbatim from config.  
- The conduct policy in plain words (what affects score, what never does).

---

## 3\. Data architecture (Option A — file-based via PR, decided)

```
data/
  periods/2026-01/ ... 2026-06/     # one folder per month
    manager_report.csv               # financials (existing schema)
    manager_retention.csv            # retention (existing schema, trimmed)
    client_capital.csv               # optional, per the Ares request
    conduct_flags.csv                # optional
  annotations.yml                    # systemic events, notes per month
  targets/2026-H1.yml, 2026-H2.yml   # frozen targets per period
```

- **Ingestion \= merge.** A monthly PR adds one period folder. CI runs the full validation (schema, aliases, PII scan, golden-history regression) as merge gates. Merge \= data live on next deploy.  
- **Separation of duties, structural:** Ares (or whoever) opens the PR; only Yasi merges; the engine scores. No single person controls input \+ approval \+ outcome. This is the Sophia lesson as infrastructure.  
- **Loader generalization:** the current H1 loader reads two fixed files; T2-A refactors it to iterate `data/periods/*`, compute per-period scores, and expose a typed `getDeskHistory()` / `getAgentHistory(alias)` API the UI consumes. H1 golden tests keep passing against the same underlying data relocated into the period structure (bit-identical outputs required).  
- **Immutability rule:** a merged period is never edited; corrections land as a new versioned file (`manager_report.v2.csv`) with a required annotation. The UI shows "revised" chips on corrected periods. Silent overwrites are structurally impossible.

## 4\. Design system

- Extend the existing dark theme (the team knows it); introduce a semantic token layer: `--status-good/-watch/-bad`, `--surface`, `--ink`, spacing scale, 2 type sizes for numbers (hero/table). Charts: Recharts, one shared theme file, max 2 series per chart, always labeled directly (no legend-hunting).  
- Component library (internal): StatCard, TrafficChip, PillarBar, TrendSpark, PeriodPicker, FreshnessChip, EmptyState, ConfirmDialog, InfoPopover(ⓘ), Breadcrumbs. Every screen composes these — visual consistency by construction.  
- Accessibility: WCAG AA contrast, color-never-alone, full keyboard nav, print stylesheet.  
- Language: English UI now; all strings in one `strings.ts` file from day one so a Farsi localization later is a file swap, not a rewrite. (Team is Persian-speaking — this is the cheap insurance.)

## 5\. What you didn't ask for (the unknown unknowns, included deliberately)

1. **Data freshness as a first-class citizen** — the \#1 silent killer of internal dashboards is stale data shown confidently.  
2. **Rule-based coaching engine** — turns the platform from a scoreboard into a management system; deterministic and inspectable, because a comp system must never say "the AI decided."  
3. **Audit log rendered for humans** — git history is the log; the platform makes it readable. Manipulation-resistance as a visible feature builds team trust.  
4. **Systemic-event annotations** — the March lesson generalized: bad months get context attached wherever they appear, so scores read as honest.  
5. **Correction-by-versioning** — real exports get corrected; the system must absorb that without enabling tampering.  
6. **strings.ts localization seam** — Farsi later for near-zero cost.  
7. **Print CSS as the PDF strategy** — zero dependencies, works forever, TJ gets clean PDFs.  
8. **Manager-view-first with an auth seam** — per-agent self-view (SOT anti-gaming rule) is designed-for but deferred to the auth sprint; the data API already separates "own data" from "peer data" so auth bolts on cleanly.

## 6\. Build phasing (three sprints, each independently shippable)

| Sprint | Scope | Outcome if you stop here |
| :---- | :---- | :---- |
| **T2-A: Data spine** | Period-folder structure, generalized loader, validation CI, period-scoped scoring API, global period selector, freshness chip, /data page | Monthly ingestion works via PR; platform still looks similar but is period-aware |
| **T2-B: The platform** | App shell \+ sidebar, Dashboard, Team grid, Agent detail (incl. payout walkthrough \+ flags), Calendar, Targets, design system components | The management platform exists; daily-usable |
| **T2-C: Decision layer** | Coaching rules engine \+ Next Actions, Reports builder \+ exports, Glossary, annotations UI, audit log rendering, print CSS, polish | Full system: analyze → decide → act → report |

Constraints carried through every sprint: /overview frozen (hash-pinned), H1 golden numbers immutable, all score-affecting flags OFF until authorized, PII gates at every boundary, feature-branch → PR → your merge.

## 7\. Metrics (is the platform working?)

- **Adoption:** manager sessions/week (target: it becomes the Monday ritual).  
- **Cycle time:** Ares export → live scores (target: \<1 day, was: a Claude session).  
- **Decision latency:** flag raised → reviewed (visible in audit log).  
- **Trust proxy:** zero disputes about score correctness that the drill-down can't resolve in one sitting.

## 8\. Red team

- **Over-build risk (highest):** 6 users. If T2-B ships and nobody opens /reports for a month, do not build T2-C's report builder further — the platform should follow usage, not the spec.  
- **Coaching-rule liability:** "next actions" adjacent to comp can be read as directives; label them "Suggested focus" and keep them out of any score path, permanently.  
- **PR-ingestion friction:** if the monthly PR proves too hard for Ares, fallback is Ares→Yasi file handoff, Yasi opens the PR. Detect: two consecutive late months.  
- **Chart misread risk:** small-n (3–5 agents) makes rank charts volatile; always show values with ranks, never rank alone.  
- **Falsifier for the whole platform:** if after 2 months the team still asks Yasi "what's my score?" instead of reading it, the UX has failed the five-year-old test — run a 30-minute watch-them-use-it session and fix what they stumble on.

