import { notFound } from "next/navigation";

import { CookStepView } from "@/components/cook-step-view";
import { requireUser } from "@/lib/supabase/server";
import { splitStepContent } from "@/lib/steps";

interface CookPageProps {
  params: Promise<{ id: string }>;
}

export default async function CookPage({ params }: CookPageProps) {
  const { id } = await params;
  const { supabase } = await requireUser();

  const { data: recipe, error } = await supabase
    .from("recipes")
    .select("id, title")
    .eq("id", id)
    .single();

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-3xl text-amber-950">Recipe lookup failed</h1>
        <p className="mt-3 text-sm text-amber-700">
          Supabase error: {error.code ?? "unknown"} — {error.message}
        </p>
        <p className="mt-2 text-xs text-amber-600">Recipe id: {id}</p>
      </main>
    );
  }

  if (!recipe) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-3xl text-amber-950">Recipe not found</h1>
        <p className="mt-3 text-sm text-amber-700">
          No recipe matched this id in the current session.
        </p>
        <p className="mt-2 text-xs text-amber-600">Recipe id: {id}</p>
      </main>
    );
  }

  const { data: steps } = await supabase
    .from("recipe_steps")
    .select("content, timer_seconds")
    .eq("recipe_id", id)
    .order("order_index");

  const expandedSteps =
    steps?.flatMap((step) => {
      const parts = splitStepContent(step.content);
      if (parts.length === 0) return [];
      return parts.map((part, index) => ({
        content: part,
        timer_seconds: index === 0 ? step.timer_seconds : null,
      }));
    }) ?? [];

  return <CookStepView title={recipe.title} steps={expandedSteps} exitHref={`/recipes/${id}`} />;
}
