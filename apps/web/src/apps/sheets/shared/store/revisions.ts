/**
 * Counters that say what of a workbook has changed since a view last drew
 * it, so the grid redraws only the rows an edit touched. They aren't state
 * React watches: the store's `revision` bumps once per change, and each
 * grid row compares its own counter to decide whether to draw again.
 */
export class Revisions {
  private next = 1;
  private readonly sheets = new Map<
    number,
    { all: number; layout: number; rows: Map<number, number> }
  >();

  private entry(sheetId: number) {
    let entry = this.sheets.get(sheetId);
    if (!entry) this.sheets.set(sheetId, (entry = { all: 0, layout: 0, rows: new Map() }));
    return entry;
  }

  /** A number that changes whenever `row` of the sheet, or the whole sheet, changes. */
  row(sheetId: number, row: number): number {
    const entry = this.sheets.get(sheetId);
    if (!entry) return 0;
    return Math.max(entry.all, entry.rows.get(row) ?? 0);
  }

  /** A number that changes whenever the sheet's row heights, column widths or zoom change. */
  layout(sheetId: number): number {
    return this.sheets.get(sheetId)?.layout ?? 0;
  }

  /** A number that changes whenever anything on the sheet changes. */
  sheet(sheetId: number): number {
    const entry = this.sheets.get(sheetId);
    if (!entry) return 0;
    let latest = Math.max(entry.all, entry.layout);
    for (const rev of entry.rows.values()) latest = Math.max(latest, rev);
    return latest;
  }

  touchRows(sheetId: number, rows: Iterable<number>): void {
    const entry = this.entry(sheetId);
    const rev = this.next++;
    for (const row of rows) entry.rows.set(row, rev);
  }

  /** Every row of the sheet needs drawing again, as after a whole column is formatted. */
  touchSheet(sheetId: number): void {
    const entry = this.entry(sheetId);
    entry.all = this.next++;
    entry.rows.clear();
  }

  /** Sizes changed: every row needs placing (and drawing) again. */
  touchLayout(sheetId: number): void {
    const entry = this.entry(sheetId);
    entry.all = entry.layout = this.next++;
    entry.rows.clear();
  }
}
