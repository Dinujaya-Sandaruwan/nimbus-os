/** The most items, and the most percent, Top 10 can show. */
export const TOP10_MAX = { items: 500, percent: 100 } as const;

/** What Top 10 AutoFilter says when the count is out of range. */
export const top10Message = (max: number) => `Enter a whole number from 1 to ${String(max)}.`;
