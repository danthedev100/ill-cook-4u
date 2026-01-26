-- Add archive support for shopping lists
ALTER TABLE IF EXISTS public.shopping_lists
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_shopping_lists_user_archived
  ON public.shopping_lists (user_id, archived_at);
