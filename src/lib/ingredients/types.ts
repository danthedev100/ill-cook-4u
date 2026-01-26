export type Qualifiers = Record<string, string | boolean>;

export interface ParsedIngredient {
  original_text: string;
  quantity_value: number | null;
  quantity_min: number | null;
  quantity_max: number | null;
  unit_raw: string | null;
  unit_norm: string | null;
  name_segment: string;
  canonical_name: string | null;
  qualifiers_json: Qualifiers;
  brand_candidate: string | null;
  parse_confidence: number;
}

export interface CanonicalizedName {
  canonical_name: string;
  qualifiers_json: Qualifiers;
}
