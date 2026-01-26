import { requireUser } from "@/lib/supabase/server";
import { ImportRecipeClient } from "@/app/recipes/import/recipe-import-client";

export default async function ImportRecipePage() {
  await requireUser();

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="font-display text-4xl text-amber-950">Import a recipe</h1>
      <p className="text-sm text-amber-700">
        Paste a URL, review the draft, and save when ready.
      </p>
      <div className="mt-8">
        <ImportRecipeClient />
      </div>
    </main>
  );
}
