import { z } from "zod";

const numberOrNull = z.preprocess((value) => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}, z.number().nullable());

export const recipeFormSchema = z.object({
  title: z.string().min(1, "Title is required."),
  description: z.string().optional().nullable(),
  author: z.string().optional().nullable(),
  servings: z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) return 4;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 4;
  }, z.number().int().positive()),
  prep_time_minutes: numberOrNull,
  cook_time_minutes: numberOrNull,
  total_time_minutes: numberOrNull,
  source_url: z.string().url().optional().nullable().or(z.literal("")),
  image_url: z.string().url().optional().nullable().or(z.literal("")),
  ingredients: z
    .array(
      z.object({
        raw_text: z.string().min(1, "Raw text is required."),
        name: z.string().optional().nullable(),
        quantity: numberOrNull,
        unit: z.string().optional().nullable(),
        section: z.string().optional().nullable(),
      })
    )
    .min(1, "Add at least one ingredient."),
  steps: z
    .array(
      z.object({
        content: z.string().min(1, "Step content is required."),
        timer_seconds: numberOrNull,
      })
    )
    .min(1, "Add at least one step."),
});

export type RecipeFormValues = z.infer<typeof recipeFormSchema>;
