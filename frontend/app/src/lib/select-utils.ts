/**
 * Pure utilities for the /select page.
 * Extracted here so they can be unit-tested without a DOM environment.
 */

/**
 * Parse a raw text-input string (may contain "$", ",", spaces) into a
 * numeric USD value.  Returns 0 for empty or unparseable input.
 */
export function parseInputValue(raw: string): number {
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  if (cleaned === "") return 0;
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Build the `h` URL query-parameter string that encodes a user's selected
 * holdings.  Only assets that are both selected AND have a positive value
 * are included.
 *
 * Format: "assetId1:value1,assetId2:value2,..."
 * Asset IDs are URI-encoded so special characters survive the round-trip
 * through the browser URL bar.
 */
export function buildHoldingsParam(
  selected: string[],
  values: Record<string, number>
): string {
  return selected
    .map((id) => `${encodeURIComponent(id)}:${values[id] ?? 0}`)
    .join(",");
}