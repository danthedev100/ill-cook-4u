-- Recipe sharing support
ALTER TABLE IF EXISTS public.recipes
  ADD COLUMN IF NOT EXISTS share_id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS is_shared boolean DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_recipes_share_id
  ON public.recipes (share_id);
