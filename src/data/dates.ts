/** A date the way the phone writes it: "Dec 12, 2026" or "12 Dec 2026". */
export function formatDay(date: Date, timeZone?: string): string {
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  });
}
