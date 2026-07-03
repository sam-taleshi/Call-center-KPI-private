# PLATFORM ARCHITECTURE — v1.1 AMENDMENTS

# Supersedes the named sections of PLATFORM\_ARCHITECTURE\_v1.md. All unnamed sections stand.

# Source: external design review (GPT), adjudicated 2026-07-03. Governance note: this file is the

# audit trail of what changed due to review and why — keep both files in reference/.

---

## A. Agent detail page (§2.3) — REWRITTEN

Order of the page, top to bottom (progressive disclosure; primary question: "how am I doing and why?"):

1. **Score \+ status chip**: "74 · ⚠ Watch · PRELIMINARY" (status per §E below).  
2. **"Why this score" panel — three bullets, plain language, auto-generated from pillar deltas:**  
   - "Client retention beat target (+8)"  
   - "Capital retained came in below target (−11)"  
   - "Conduct: ×1.00 — no effect on score" The conduct line ALWAYS renders, including when it is 1.00. Proving the deduction that didn't happen is a trust feature (Lida precedent).  
3. **What changed since last month** — one-line delta summary (accepted category-standard gap).  
4. **Suggested focus** (single top coaching item; rest collapsed).  
5. — fold —  
6. Pillar bars (with targets, ⓘ), calculation walkthrough (always expanded one level: score → formula → pillars; raw inputs one click deeper, each row carrying an "immutable · from Upload \#N" badge).  
7. Compact history: current month, previous month, quarter median. Full table behind "View full history."  
8. Payout panel, flags panel (platform-issue flags labeled "does not affect score"), remaining coaching items with lifecycle state (New / Acknowledged / Done / Dismissed — localStorage, manager-only, never score-affecting).

## B. Deleted / merged surfaces (over-build cuts)

- **/calendar** — deleted. Systemic-event annotations render inside the global PeriodPicker (months with annotations carry a marker \+ tooltip) and on any screen displaying an annotated month.  
- **Report builder** — replaced by three predefined exports on /reports: (1) Monthly Desk Report (TJ-ready), (2) Agent Report (per alias), (3) Raw Period CSV. Print CSS remains the PDF strategy. No saved-reports UI; exports are stateless.  
- **Team grid** — no search, no sort controls. Fixed order: Needs-Attention group first, then score descending. Initials, not photos.  
- **/glossary** — kept, renamed **/help ("Help & Rules")**: metric definitions \+ coaching rules verbatim \+ conduct policy in plain words \+ the monthly upload how-to. It is the single trust-and-teaching surface, not a duplicate of ⓘ content.

## C. Small-n statistics policy (applies to every chart)

- Desk aggregate \= **median**, always shown with n ("median of 3 agents").  
- Trend indicators \= **3-month rolling**, never single MoM arrows.  
- No sparklines until ≥12 months of data exist; agent cards show current value \+ MoM delta only.  
- No rank-only displays; values always accompany ranks.

## D. Trust surface (new, cross-cutting)

- Every score view and every export footer carries the **calculation snapshot**: engine version · input file \+ version (e.g., 2026-06.v2) · targets file (e.g., 2026-H2) · computed date · upload/PR ref.  
- **/data trust panel** per period: "Uploaded by \[PR author\] · Approved by \[merger\] · Calculated automatically · Not manually editable." Separation of duties, made visible.  
- Every raw-input view renders read-only/immutable badges.

## E. Score status \+ correction reconciliation (resolves the §0.8 vs §3 contradiction)

- Period status: **PRELIMINARY** (loaded, current month may still be corrected) → **FINAL** (period closed by explicit annotation entry). Status chip renders next to every score.  
- **/overview is the H1 payment statement of record**: it reflects what was actually paid, is never recomputed, and remains hash-frozen permanently. Operational views (/team, /reports, /h2) always compute from the latest corrected data. If a correction makes an operational figure differ from the payment record, the operational view shows: "revised after payment — differs from H1 record".  
- **Correction-after-review notification:** when a period gains a v2 file, every screen rendering that period shows a banner: "This month's data was corrected on \[date\] — review previous decisions." The banner clears per-manager via acknowledgment (localStorage).  
- Correction workflow rendered visually on /data: Original → Correction (v2) → Supersedes → both preserved in audit. The uploader guide states explicitly: never edit or delete a merged file; add a v2 file \+ annotation.

## F. Validation & schema resilience (§2.5, §3 amendments)

- Validation findings carry severity: **Error** (blocks merge) / **Warning** / **Info**.  
- Every failure renders: Problem → Why → Exactly how to fix → Re-run checklist.  
- Upload guide step 0: "Run `npm run validate:data` locally before opening the PR" (prevention before the PR, using the existing tool — no new tooling).  
- /data page leads with the **Monthly Upload Checklist** (export → verify → validate → PR → merge); history table second.  
- Schema files carry a `schema_version` header row; the validator states which versions it accepts and the recovery process when a CRM export changes shape (documented in /help).

## G. Manager View banner (auth interim)

Every employee-centric screen renders a persistent banner: "**Manager view.** Agents currently receive exported reports only; self-service view ships with the auth release." Agent-oriented data APIs remain as designed (the auth seam is deliberate).

## H. Sprint impact

- **T2-A:** \+period `status` field (preliminary/final) in period metadata; \+upload/PR ref captured for the calculation snapshot; validation severity levels. (Small additions; if the T2-A build has already started, deliver these as the first items of T2-B instead.)  
- **T2-B:** builds §A/§B/§C/§D/§G as amended.  
- **T2-C:** coaching lifecycle, correction-notification banner, /help, predefined exports.

