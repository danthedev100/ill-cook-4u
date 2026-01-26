"use client";

import type { UseFormRegister } from "react-hook-form";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { RecipeFormValues } from "@/lib/recipe-schema";

interface IngredientEditorProps {
  index: number;
  onRemove: () => void;
  register: UseFormRegister<RecipeFormValues>;
}

export function IngredientEditor({
  index,
  onRemove,
  register,
}: IngredientEditorProps) {
  return (
    <div className="grid gap-3 rounded-2xl border border-amber-100 bg-white/70 p-4 shadow-sm md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <div className="md:col-span-1">
        <Input placeholder="Raw text (required)" {...register(`ingredients.${index}.raw_text`)} />
      </div>
      <Input placeholder="Name" {...register(`ingredients.${index}.name`)} />
      <Input
        type="number"
        step="any"
        placeholder="Qty"
        {...register(`ingredients.${index}.quantity`)}
      />
      <Input placeholder="Unit" {...register(`ingredients.${index}.unit`)} />
      <Button type="button" variant="ghost" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}
