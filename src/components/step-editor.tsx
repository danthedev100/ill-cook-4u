"use client";

import type { UseFormRegister } from "react-hook-form";

import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { RecipeFormValues } from "@/lib/recipe-schema";

interface StepEditorProps {
  index: number;
  onRemove: () => void;
  register: UseFormRegister<RecipeFormValues>;
}

export function StepEditor({
  index,
  onRemove,
  register,
}: StepEditorProps) {
  return (
    <div className="grid gap-3 rounded-2xl border border-amber-100 bg-white/70 p-4 shadow-sm">
      <Textarea placeholder="Step details" {...register(`steps.${index}.content`)} />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="number"
          step="1"
          placeholder="Timer seconds (optional)"
          {...register(`steps.${index}.timer_seconds`)}
        />
        <Button type="button" variant="ghost" onClick={onRemove}>
          Remove step
        </Button>
      </div>
    </div>
  );
}
