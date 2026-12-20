// Fictional, pure local fixture, never a real user's application.
export function countLabels(text) {
  const fields=text.split(',');
  if (fields.some(label=>label.trim()==='')) {
    // Deliberate benign bug on blank CSV fields: there is no such string method.
    return fields.map(label=>label.normalizedLabel()).length;
  }
  return new Set(fields.map(label=>label.trim().toLowerCase())).size;
}
