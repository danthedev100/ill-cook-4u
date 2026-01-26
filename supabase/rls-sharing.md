## Public recipe sharing RLS guidance

These policies allow **read-only public access** to shared recipes while keeping all other data private.
Apply in Supabase SQL Editor after adding the `share_id` and `is_shared` columns.

```sql
-- Recipes: allow public read of shared recipes
CREATE POLICY "Public can read shared recipes"
  ON public.recipes
  FOR SELECT
  USING (is_shared = true);

-- Recipe ingredients: allow public read if parent recipe is shared
CREATE POLICY "Public can read ingredients for shared recipes"
  ON public.recipe_ingredients
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.recipes
      WHERE recipes.id = recipe_ingredients.recipe_id
        AND recipes.is_shared = true
    )
  );

-- Recipe steps: allow public read if parent recipe is shared
CREATE POLICY "Public can read steps for shared recipes"
  ON public.recipe_steps
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.recipes
      WHERE recipes.id = recipe_steps.recipe_id
        AND recipes.is_shared = true
    )
  );
```

Notes:
- These policies do not grant write access to public users.
- Existing user-owned policies remain intact.
