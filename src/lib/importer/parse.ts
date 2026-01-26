import * as cheerio from "cheerio";

import { stripLeadingMarkers } from "@/lib/units/metric";
import { parseIngredientLine } from "@/lib/ingredients/parse";
import { buildTimeExtraction } from "@/lib/importer/time";

export interface RecipeDraft {
  title: string;
  description: string | null;
  author: string | null;
  servings: number | null;
  prep_time_minutes: number | null;
  cook_time_minutes: number | null;
  total_time_minutes: number | null;
  source_url: string;
  image_url: string | null;
  time_debug?: {
    prep_raw?: string | null;
    cook_raw?: string | null;
    total_raw?: string | null;
    ready_raw?: string | null;
    confidence?: {
      prep: number;
      cook: number;
      total: number;
    };
  };
  ingredients: Array<{
    raw_text: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    section: string | null;
    order_index: number;
  }>;
  steps: Array<{
    content: string;
    timer_seconds: number | null;
    order_index: number;
  }>;
}

function normalizeInstruction(instruction: unknown) {
  if (typeof instruction === "string") return instruction;
  if (instruction && typeof instruction === "object") {
    const text = (instruction as { text?: string }).text;
    return typeof text === "string" ? text : "";
  }
  return "";
}

function parseServings(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const match = value.match(/(\d+)/);
    if (match) return Number(match[1]);
  }
  return null;
}

function parseAuthor(value: unknown): string | null {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    const names: string[] = value
      .map((item) => parseAuthor(item))
      .filter((name): name is string => typeof name === "string" && name.length > 0);
    return names.length ? names.join(", ") : null;
  }
  if (value && typeof value === "object") {
    const name = (value as { name?: unknown }).name;
    return typeof name === "string" ? name.trim() : null;
  }
  return null;
}

function extractJsonLdRecipe($: cheerio.CheerioAPI) {
  const scripts = $('script[type="application/ld+json"]');
  const candidates: Array<Record<string, unknown>> = [];

  const pushCandidate = (value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      candidates.push(value as Record<string, unknown>);
    }
  };

  scripts.each((_, el) => {
    const content = $(el).contents().text();
    try {
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        parsed.forEach(pushCandidate);
      } else if (parsed && typeof parsed === "object" && "@graph" in parsed) {
        const graph = (parsed as Record<string, unknown>)["@graph"];
        if (Array.isArray(graph)) {
          graph.forEach(pushCandidate);
        } else {
          pushCandidate(graph);
        }
      } else {
        pushCandidate(parsed);
      }
    } catch {
      return;
    }
  });

  return candidates.find((item) => {
    const type = item?.["@type"];
    if (Array.isArray(type)) return type.includes("Recipe");
    return type === "Recipe";
  });
}

function extractList($: cheerio.CheerioAPI, selector: string) {
  const listItems = $(selector)
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);
  return Array.from(new Set(listItems));
}

export function parseRecipe(html: string, sourceUrl: string): RecipeDraft {
  const $ = cheerio.load(html);
  const jsonLd = extractJsonLdRecipe($);

  const jsonLdTitle = typeof jsonLd?.name === "string" ? jsonLd.name : "";
  const title =
    jsonLdTitle ||
    $("h1").first().text().trim() ||
    $("title").first().text().trim() ||
    "Untitled recipe";

  const description = typeof jsonLd?.description === "string" ? jsonLd.description : null;
  const author =
    parseAuthor(jsonLd?.author) ||
    $('meta[name="author"]').attr("content")?.trim() ||
    null;
  const servings = parseServings(jsonLd?.recipeYield);
  const timeExtraction = buildTimeExtraction({
    jsonld: (jsonLd as Record<string, unknown> | null) ?? null,
    labelText: $.text(),
    heuristicText: $("body").text(),
  });
  const prepTime = timeExtraction.prep.minutes;
  const cookTime = timeExtraction.cook.minutes;
  const totalTime = timeExtraction.total.minutes ?? timeExtraction.ready.minutes;
  const derivedTotalTime =
    totalTime ??
    (prepTime && cookTime ? prepTime + cookTime : null) ??
    null;
  const derivedCookTime =
    cookTime ??
    (derivedTotalTime && prepTime ? derivedTotalTime - prepTime : null) ??
    null;
  const imageCandidate = Array.isArray(jsonLd?.image) ? jsonLd.image[0] : jsonLd?.image;
  const jsonLdImage = typeof imageCandidate === "string" ? imageCandidate : null;
  const ogImage = $('meta[property="og:image"]').attr("content")?.trim() || null;
  const twitterImage = $('meta[name="twitter:image"]').attr("content")?.trim() || null;
  const image = jsonLdImage || ogImage || twitterImage;

  const ingredientLines: string[] = Array.isArray(jsonLd?.recipeIngredient)
    ? jsonLd.recipeIngredient
    : Array.isArray(jsonLd?.ingredients)
      ? jsonLd.ingredients
      : [];

  const instructionLines: string[] = Array.isArray(jsonLd?.recipeInstructions)
    ? jsonLd.recipeInstructions.map(normalizeInstruction).filter(Boolean)
    : typeof jsonLd?.recipeInstructions === "string"
      ? [jsonLd.recipeInstructions]
      : [];

  const fallbackIngredients =
    ingredientLines.length > 0
      ? ingredientLines
      : extractList(
          $,
          '[class*="ingredient" i] li, [id*="ingredient" i] li'
        );

  const fallbackSteps =
    instructionLines.length > 0
      ? instructionLines
      : extractList(
          $,
          '[class*="instruction" i] li, [class*="direction" i] li, [id*="instruction" i] li, [id*="direction" i] li'
        );

  const ingredients = fallbackIngredients.map((line, index) => {
    const cleanedLine = stripLeadingMarkers(line);
    const parsed = parseIngredientLine(cleanedLine);
    return {
      raw_text: cleanedLine || line,
      name: parsed.canonical_name || parsed.name_segment || cleanedLine || line,
      quantity: parsed.quantity_value ?? parsed.quantity_min ?? null,
      unit: parsed.unit_norm ?? parsed.unit_raw ?? null,
      section: null,
      order_index: index,
    };
  });

  const steps = fallbackSteps.map((step, index) => ({
    content: step,
    timer_seconds: null,
    order_index: index,
  }));

  return {
    title,
    description,
    author,
    servings,
    prep_time_minutes: prepTime,
    cook_time_minutes: derivedCookTime ?? cookTime,
    total_time_minutes: derivedTotalTime,
    time_debug: {
      prep_raw: timeExtraction.prep.raw,
      cook_raw: timeExtraction.cook.raw,
      total_raw: timeExtraction.total.raw ?? timeExtraction.ready.raw,
      ready_raw: timeExtraction.ready.raw,
      confidence: {
        prep: timeExtraction.prep.confidence,
        cook: timeExtraction.cook.confidence,
        total: timeExtraction.total.confidence,
      },
    },
    source_url: sourceUrl,
    image_url: image,
    ingredients,
    steps,
  };
}
