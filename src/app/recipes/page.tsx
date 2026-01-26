import Link from "next/link";

import { requireUser } from "@/lib/supabase/server";
import { RecipesClient } from "@/app/recipes/recipes-client";
import { Button } from "@/components/ui/button";

export default async function RecipesPage() {
  const { supabase } = await requireUser();

  const { data: recipes } = await supabase
    .from("recipes")
    .select(
      "id, title, description, servings, image_url, prep_time_minutes, cook_time_minutes, total_time_minutes, source_url"
    )
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-amber-950">Your Cookbook</h1>
          <p className="text-sm text-amber-700">
            Save and revisit the recipes you love most.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="secondary" asChild>
            <Link href="/recipes/import">Import recipe</Link>
          </Button>
          <Button asChild>
            <Link href="/recipes/new">Create new</Link>
          </Button>
        </div>
      </div>

      {recipes && recipes.length > 0 ? (
        <RecipesClient recipes={recipes} />
      ) : (
        <div className="mt-12 rounded-3xl border border-amber-100 bg-white/70 p-10 text-center shadow-sm">
          <h2 className="font-display text-2xl text-amber-950">No recipes yet</h2>
          <p className="mt-2 text-sm text-amber-700">
            Import your first recipe or create one from scratch.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="secondary" asChild>
              <Link href="/recipes/import">Import recipe</Link>
            </Button>
            <Button asChild>
              <Link href="/recipes/new">Create new</Link>
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}
