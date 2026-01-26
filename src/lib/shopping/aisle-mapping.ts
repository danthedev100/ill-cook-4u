export type AisleMappingRow = {
  canonical_name: string;
  aisle_id: string;
};

export type AisleMappableItem = {
  canonical_name: string;
  aisle_id: string | null;
};

export function applyAisleMapping<T extends AisleMappableItem>(
  items: T[],
  mappings: AisleMappingRow[]
): T[] {
  if (items.length === 0 || mappings.length === 0) return items;
  const map = new Map<string, string>();
  mappings.forEach((row) => {
    if (row.canonical_name && row.aisle_id) {
      map.set(row.canonical_name.toLowerCase(), row.aisle_id);
    }
  });
  return items.map((item) => {
    if (item.aisle_id) return item;
    const mapped = map.get(item.canonical_name.toLowerCase());
    if (!mapped) return item;
    return { ...item, aisle_id: mapped };
  });
}
