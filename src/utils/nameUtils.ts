/**
 * Removes an accidentally duplicated trailing word from a full name
 * (e.g. "Gourab Halder Halder" -> "Gourab Halder", "Anik Baidya Baidya" -> "Anik Baidya").
 */
export function dedupeRepeatedLastName(rawName: string | undefined | null): string {
  const cleaned = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const parts = cleaned.split(' ');
  while (
    parts.length >= 2 &&
    parts[parts.length - 1].toLowerCase() === parts[parts.length - 2].toLowerCase()
  ) {
    parts.pop();
  }
  return parts.join(' ');
}

/**
 * Joins optional first and last name fields without duplicating the last name.
 */
export function combineFullName(firstName: string, lastName?: string): string {
  const first = (firstName || '').trim().replace(/\s+/g, ' ');
  const last = (lastName || '').trim().replace(/\s+/g, ' ');
  if (!last) return dedupeRepeatedLastName(first);
  if (!first) return dedupeRepeatedLastName(last);
  const firstLower = first.toLowerCase();
  const lastLower = last.toLowerCase();
  if (firstLower === lastLower || firstLower.endsWith(` ${lastLower}`)) {
    return dedupeRepeatedLastName(first);
  }
  return dedupeRepeatedLastName(`${first} ${last}`);
}
