export const UNIT_NORMALIZATION_MAP: Record<string, string> = {
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  tbsp: "tbsp",
  tbs: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  cup: "cup",
  cups: "cup",
  ml: "ml",
  milliliter: "ml",
  milliliters: "ml",
  l: "l",
  liter: "l",
  liters: "l",
  g: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  oz: "oz",
  ounce: "oz",
  ounces: "oz",
  lb: "lb",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  pc: "pcs",
  pcs: "pcs",
  piece: "pcs",
  pieces: "pcs",
};

export function normalizeUnit(unitRaw: string | null | undefined) {
  if (!unitRaw) return null;
  const cleaned = unitRaw.toLowerCase().replace(/\./g, "").trim();
  return UNIT_NORMALIZATION_MAP[cleaned] ?? cleaned;
}
