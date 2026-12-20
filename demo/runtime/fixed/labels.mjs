// Prepared repair for the same fictional CSV: skip blanks, trim and deduplicate.
export function countLabels(text) {
  return new Set(text.split(',').map(label=>label.trim().toLowerCase()).filter(Boolean)).size;
}
