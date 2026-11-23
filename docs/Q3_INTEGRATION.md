# Q3 2026 integration

Q3 is available at `/q3`. The shared period navigation links the unchanged H1 statement, the existing H2 design preview, and the new Q3 workspace.

## Source snapshot

- Workbook: Q3-2026_Retention-Desk_Bonus_Explained
- Source: https://docs.google.com/spreadsheets/d/1D52aWVyKaZjEYQ5Aw-65iwGNUfJn3evkeJhH_6c3rRw/edit
- Covered period: 2026-07-01 through 2026-09-30
- CRM export date documented by the workbook: 2026-10-01
- Import date: 2026-11-23
- `data/q3/snapshot.json`: 11,147 clients, 180 source scenarios, five source scorecard results and the Q2/Q3 comparison.
- Client IDs are replaced with stable opaque references using the repository's existing pseudonymization scheme. Raw CRM IDs and payroll legal names are not stored in the Q3 snapshot.

## Routes and modules

- `app/(app)/q3`: overview, full scorecard, Q2/Q3 comparisons, searchable and paginated clients, whale filter, scoring guide, source notes and scenario controls.
- `lib/q3/model.ts`: pure, explicitly versioned quarterly policy; isolated from the H1 engine.
- `lib/q3/data.ts`: snapshot loading, server-side only in application routes.
- `GET /api/q3`: recompute a bounded five-manager summary from validated scenario parameters.
- `GET /api/q3?view=clients`: filter, sort and paginate the client snapshot; `export=1` downloads the selected client population as CSV.

Scenario controls are in-memory previews. They cannot write the source spreadsheet, salary settings, H1 data, or approval state. The application does not assert that the calculated bonus has been approved or paid. The existing authentication stubs are not changed by this integration.

## Policy and reconciliation

The default policy reproduces all five source scores, percentages and bonuses. Source quarterly bonus total is $2,292.58508370932 (displayed as $2,292.59). Q3 uses full book, excludes IB accounts, target $810,000, 25%-of-target whale threshold with 25% tail, 60-point bonus floor, cap 20%, exponent 1.5 and conduct 1.

Financial totals and whale-adjusted capital are calculated from eligible client rows. The threshold follows the selected target, unlike the source's fixed scenario lookup. Source client-count and repeat-depositor aggregates remain explicit inputs: transaction-level repeat-deposit counts are not supplied.

Known source issues are disclosed in the UI:

- Three zero-movement client rows remain in the source active counts.
- Thirty alternate scenario rows have a one-account emptied-count discrepancy. The current full/exclude/tail baseline reconciles; discrepancies remain visible for alternate scenarios.
- Conduct multiplies the score, not the bonus. A 0.5 multiplier therefore produces zero bonus under the 60-point hurdle. The integration preserves this policy rather than silently substituting a new pay rule.
- Q2 and Q3 comparison figures both include IB accounts, unlike the baseline scorecard. Handover is counted only in the Full comparison; displayed deltas always use the visibly selected basis. Armin/Mahya have partial Q2 history.
- The source comparison inputs are whole-dollar figures, so displayed decomposition can differ by one dollar due to source rounding.

H1 source pages, data, engine and golden numbers are unchanged. `/h2` remains a proposal preview based on H1 scores, not actual Q3 calculations. The inherited README contains obsolete scaffold/pool language; current policy code and source documents take precedence.

## Updating the snapshot

Import a complete replacement snapshot with the same schema, pseudonymize client IDs before writing, preserve source provenance, validate scenario keys, and run the full test suite. Do not claim live synchronization; a new source export must be explicitly imported. Never patch historical H1 data to match Q3.
