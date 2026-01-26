import { IngredientSettingsClient } from "@/components/settings/ingredient-settings-client";

export default function IngredientSettingsPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="space-y-2">
        <h1 className="font-display text-4xl text-amber-950">Ingredient settings</h1>
        <p className="text-sm text-amber-700">
          Maintain synonyms and review unmapped ingredients.
        </p>
      </div>
      <div className="mt-8">
        <IngredientSettingsClient />
      </div>
    </main>
  );
}
