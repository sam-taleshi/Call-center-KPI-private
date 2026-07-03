# Monthly Upload Guide — adding a month of data

**Who this is for:** whoever uploads the monthly CRM data (Ares, or Yasi). No git,
no terminal, no coding. If you can drag a file into a web page, you can do this.

**The idea in one sentence:** each month is one folder of CSV files; you add the
folder on GitHub in your browser, a check makes sure the data is clean, and Yasi
merges it — then the new month is live.

---

## Before you start

You need two files exported from the CRM for the month:

- `manager_report.csv` — the financials (deposits, withdrawals, net deposit, PNL).
- `manager_retention.csv` — the retention numbers (active clients, reactivations,
  redeposits). Some months (like January) don't have this — that's fine.

Two rules that matter:

1. **Aliases only.** The files use stage aliases (Lida, Radin, Lara …), never real
   names, phone numbers, emails, or client IDs.
2. **The month inside the file must match the folder.** A folder named `2026-07`
   must contain rows that say `Jul`.

---

## Step 0 — (optional) check it yourself first

If you have the project open on a computer with the tools installed, run:

```
npm run validate:data
```

It prints any problem in plain language. You can skip this and rely on the PR
check in Step 4 instead — either way the data can't go live until the check is
green. Checking locally just saves a round-trip.

---

## Step 1 — open the data folder on GitHub

In your browser, go to the repository, then open the `data/periods/` folder.
You'll see one folder per month: `2026-01`, `2026-02`, and so on.

## Step 2 — make the new month's folder

Click **Add file → Create new file**. In the name box, type the month folder and a
file name together, like:

```
2026-07/manager_report.csv
```

Typing the `/` makes GitHub create the `2026-07` folder for you. Paste the file's
contents (or use **Upload files** and drag the CSV in).

## Step 3 — add the other file(s)

Repeat for `manager_retention.csv` if the month has one. Drag both files into the
`2026-07` folder.

## Step 4 — GitHub opens a pull request for you

When you save, GitHub offers to **"Propose changes"** / **"Create a pull
request."** Click it. You don't need to create branches — GitHub does that
automatically. Fill in the short checklist that appears (the period and where the
data came from).

## Step 5 — read the check

The pull request runs a **validation check** automatically. Give it a minute.

- ✅ **Green check** — the data is clean. Ready for Yasi to merge.
- ❌ **Red X** — click **Details** and read the **first error line**. Every error
  says the same three things:
  - **Problem** — what's wrong (e.g. "Row month 'Jun' does not match folder 2026-07").
  - **Why** — why it matters.
  - **Fix** — exactly what to change.

  Fix the file (edit it in the browser and commit again), and the check re-runs.

## Step 6 — Yasi merges

The person who uploads is **not** the person who merges — that separation is the
whole point (no one controls the input *and* the approval *and* the score). Yasi
reviews the green check and merges. On the next deploy, the new month is live.

---

## Correcting a month that's already merged

**Never edit or delete a file that has already been merged.** That would rewrite
history silently, which the system is built to prevent. Instead:

1. Add a **new** file next to the original, with `.v2` in the name:
   `data/periods/2026-05/manager_report.v2.csv`.
2. Add a note explaining the correction to `data/annotations.yml`:

   ```yaml
   - period: 2026-05
     kind: correction
     label: May 2026 — corrected net deposit
     note: "Ares re-exported May after a deposit was mis-booked; v2 supersedes v1."
   ```

The validation check **requires** that annotation — a `.v2` file with no note is a
hard error, on purpose. Operational screens then use the v2 numbers, both files
stay in the record, and anyone can see exactly what changed and why.

> Money can also change *after* a month closes (a chargeback, a reversal). Those do
> **not** go into a closed month — they're booked into the current open month's
> adjustments ledger (`data/adjustments/YYYY-MM.csv`). Ask Yasi if you need one.
