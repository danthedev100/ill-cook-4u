"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useFieldArray, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { IngredientEditor } from "@/components/ingredient-editor";
import { StepEditor } from "@/components/step-editor";
import { recipeFormSchema, type RecipeFormValues } from "@/lib/recipe-schema";
import {
  parseIngredientLineRaw,
  parseNumericValue,
  stripLeadingMarkers,
} from "@/lib/units/metric";

interface RecipeFormProps {
  initialValues?: RecipeFormValues;
  submitLabel: string;
  onSubmit: (values: RecipeFormValues) => Promise<void>;
}

export function RecipeForm({ initialValues, submitLabel, onSubmit }: RecipeFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalizedInitialValues = useMemo(() => {
    if (!initialValues) return undefined;
    return {
      ...initialValues,
      ingredients: initialValues.ingredients.map((ingredient) => {
        const cleanedRaw = stripLeadingMarkers(ingredient.raw_text);
        const fallback = parseIngredientLineRaw(cleanedRaw);
        const parsedQuantity =
          parseNumericValue(ingredient.quantity) ?? fallback.quantity ?? null;
        const parsedUnit = ingredient.unit?.trim() || fallback.unit || "";
        const parsedName =
          ingredient.name?.trim() && ingredient.name !== ingredient.raw_text
            ? ingredient.name.trim()
            : fallback.name || cleanedRaw || ingredient.raw_text;

        return {
          ...ingredient,
          raw_text: cleanedRaw || ingredient.raw_text,
          name: parsedName,
          quantity: parsedQuantity,
          unit: parsedUnit,
        };
      }),
    };
  }, [initialValues]);

  const form = useForm<RecipeFormValues>({
    resolver: zodResolver(recipeFormSchema) as Resolver<RecipeFormValues>,
    defaultValues:
      normalizedInitialValues ?? {
        title: "",
        description: "",
        author: "",
        servings: 4,
        prep_time_minutes: null,
        cook_time_minutes: null,
        total_time_minutes: null,
        source_url: "",
        image_url: "",
        ingredients: [{ raw_text: "", name: "", quantity: null, unit: "", section: "" }],
        steps: [{ content: "", timer_seconds: null }],
      },
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
    control,
    reset,
    setValue,
  } = form;

  const ingredientsFieldArray = useFieldArray({ control, name: "ingredients" });
  const stepsFieldArray = useFieldArray({ control, name: "steps" });
  const watchedIngredients = useWatch({ control, name: "ingredients" });
  const appliedRef = useRef<Record<number, string>>({});

  useEffect(() => {
    if (normalizedInitialValues) {
      reset(normalizedInitialValues);
    }
  }, [normalizedInitialValues, reset]);

  useEffect(() => {
    if (!watchedIngredients) return;
    watchedIngredients.forEach((ingredient, index) => {
      if (!ingredient?.raw_text) return;
      if (appliedRef.current[index] === ingredient.raw_text) return;
      const fallback = parseIngredientLineRaw(ingredient.raw_text);
      if (
        (ingredient.name?.trim() === "" || ingredient.name === ingredient.raw_text) &&
        fallback.name
      ) {
        setValue(`ingredients.${index}.name`, fallback.name, { shouldDirty: false });
      }
      if (ingredient.quantity === null && fallback.quantity !== null) {
        setValue(`ingredients.${index}.quantity`, fallback.quantity, { shouldDirty: false });
      }
      if (!ingredient.unit && fallback.unit) {
        setValue(`ingredients.${index}.unit`, fallback.unit, { shouldDirty: false });
      }
      appliedRef.current[index] = ingredient.raw_text;
    });
  }, [watchedIngredients, setValue]);

  const submitHandler = async (values: RecipeFormValues) => {
    setLoading(true);
    setError(null);
    try {
      const normalized = {
        ...values,
        total_time_minutes:
          values.total_time_minutes ??
          (values.prep_time_minutes !== null && values.cook_time_minutes !== null
            ? values.prep_time_minutes + values.cook_time_minutes
            : null),
        ingredients: values.ingredients.map((ingredient) => {
          const cleanedRaw = stripLeadingMarkers(ingredient.raw_text);
          const fallback = parseIngredientLineRaw(cleanedRaw);
          return {
            ...ingredient,
            raw_text: cleanedRaw || ingredient.raw_text,
            name: ingredient.name?.trim() || fallback.name || cleanedRaw || ingredient.raw_text,
            quantity: parseNumericValue(ingredient.quantity) ?? fallback.quantity ?? null,
            unit: ingredient.unit?.trim() || fallback.unit || null,
            section: ingredient.section?.trim() || null,
          };
        }),
      };
      await onSubmit(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="space-y-8" onSubmit={handleSubmit(submitHandler)}>
      <Card className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="title">Recipe title</Label>
            <Input id="title" {...register("title")} />
            {errors.title && <p className="text-xs text-rose-600">{errors.title.message}</p>}
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" {...register("description")} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="author">Author</Label>
            <Input id="author" placeholder="Recipe author (optional)" {...register("author")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="servings">Servings</Label>
            <Input id="servings" type="number" min={1} {...register("servings")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="prep_time_minutes">Prep time (minutes)</Label>
            <Input id="prep_time_minutes" type="number" {...register("prep_time_minutes")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cook_time_minutes">Cook time (minutes)</Label>
            <Input id="cook_time_minutes" type="number" {...register("cook_time_minutes")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="total_time_minutes">Total time (minutes)</Label>
            <Input id="total_time_minutes" type="number" {...register("total_time_minutes")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="source_url">Source URL</Label>
            <Input id="source_url" {...register("source_url")} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="image_url">Image URL</Label>
            <Input id="image_url" {...register("image_url")} />
          </div>
        </div>
      </Card>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-amber-950">Ingredients</h2>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              ingredientsFieldArray.append({
                raw_text: "",
                name: "",
                quantity: null,
                unit: "",
                section: "",
              })
            }
          >
            Add ingredient
          </Button>
        </div>
        {errors.ingredients && (
          <p className="text-xs text-rose-600">{errors.ingredients.message as string}</p>
        )}
        <div className="space-y-3">
          {ingredientsFieldArray.fields.map((field, index) => (
            <IngredientEditor
              key={field.id}
              index={index}
              register={register}
              onRemove={() => ingredientsFieldArray.remove(index)}
            />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-amber-950">Steps</h2>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              stepsFieldArray.append({
                content: "",
                timer_seconds: null,
              })
            }
          >
            Add step
          </Button>
        </div>
        {errors.steps && <p className="text-xs text-rose-600">{errors.steps.message as string}</p>}
        <div className="space-y-3">
          {stepsFieldArray.fields.map((field, index) => (
            <StepEditor
              key={field.id}
              index={index}
              register={register}
              onRemove={() => stepsFieldArray.remove(index)}
            />
          ))}
        </div>
      </section>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
