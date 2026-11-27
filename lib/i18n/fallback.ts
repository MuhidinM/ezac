/**
 * A translation with every gap filled from the English source: a key that is
 * missing, empty or of the wrong kind (a string where English has an object)
 * reads as the English text, so a page in a new or half-translated language
 * never shows a blank or breaks. The type-check (Messages<typeof en>) already
 * refuses missing keys in the dictionaries; this covers what it can't see,
 * such as a sheet imported with an empty cell.
 *
 * Arrays keep English's length: each item is the translation's item at the
 * same position, filled from the English one.
 */
export function withFallback<T>(source: T, translation: unknown): T {
  if (typeof source === "string") {
    return (typeof translation === "string" && translation.trim() !== "" ? translation : source) as T;
  }
  if (Array.isArray(source)) {
    const items = Array.isArray(translation) ? translation : [];
    return source.map((item, index) => withFallback(item, items[index])) as T;
  }
  if (source && typeof source === "object") {
    const translated = translation && typeof translation === "object" && !Array.isArray(translation) ? (translation as Record<string, unknown>) : {};
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      result[key] = withFallback(value, Object.prototype.hasOwnProperty.call(translated, key) ? translated[key] : undefined);
    }
    return result as T;
  }
  return (translation === undefined ? source : translation) as T;
}
