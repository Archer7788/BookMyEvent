export const eventCategories = [
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'sports', label: 'Sports' },
  { value: 'theatre', label: 'Theatre' },
  { value: 'festival', label: 'Festival' },
  { value: 'other', label: 'Other' },
] as const;

export function readEventCategory(value: unknown, previousCategory?: string): string | null {
  if (typeof value !== 'string') return null;
  const category = value.trim();
  // Existing events can retain a category that predates the fixed list.
  if (category && category === previousCategory) return category;

  const normalized = category.toLowerCase();
  return eventCategories.find(({ value }) => value === normalized)?.value ?? null;
}
