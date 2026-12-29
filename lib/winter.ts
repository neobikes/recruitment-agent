/** Whether the greeting has its snow: until `until`, that second included. Both are in Unix seconds. */
export function isWinter(until: number | undefined, nowS: number): boolean {
  return until !== undefined && nowS <= until;
}
