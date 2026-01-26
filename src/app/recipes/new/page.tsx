import Link from "next/link";

import { requireUser } from "@/lib/supabase/server";
import { NewRecipeClient } from "@/app/recipes/new/recipe-new-client";

export default async function NewRecipePage() {
  await requireUser();

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="font-display text-4xl text-amber-950">Create a recipe</h1>
      <p className="text-sm text-amber-700">Enter the details, ingredients, and steps.</p>
      <div className="mt-6 rounded-3xl border border-amber-100 bg-white/70 p-6">
        <p className="text-sm text-amber-700">
          Prefer to import? Use the URL importer and review before saving.
        </p>
        <div className="mt-3">
          <Link className="text-sm font-semibold text-amber-900 underline" href="/recipes/import">
            Import a recipe instead
          </Link>
        </div>
      </div>
      <div className="mt-8">
        <NewRecipeClient />
      </div>
    </main>
  );
}
