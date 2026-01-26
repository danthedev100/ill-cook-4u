-- Procurement engine schema + seeds
-- Safe to re-run: uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS

-- Extensions (in case not already enabled)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Core: recipes (augment)
ALTER TABLE IF EXISTS public.recipes
  ADD COLUMN IF NOT EXISTS servings_default int,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

-- Core: recipe_ingredients (augment structured fields)
ALTER TABLE IF EXISTS public.recipe_ingredients
  ADD COLUMN IF NOT EXISTS line_index int,
  ADD COLUMN IF NOT EXISTS original_text text,
  ADD COLUMN IF NOT EXISTS quantity_value numeric,
  ADD COLUMN IF NOT EXISTS quantity_min numeric,
  ADD COLUMN IF NOT EXISTS quantity_max numeric,
  ADD COLUMN IF NOT EXISTS unit_raw text,
  ADD COLUMN IF NOT EXISTS unit_norm text,
  ADD COLUMN IF NOT EXISTS canonical_name text,
  ADD COLUMN IF NOT EXISTS qualifiers_json jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS brand_candidate text,
  ADD COLUMN IF NOT EXISTS parse_confidence numeric,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

-- Classification / dictionaries (define before references)
CREATE TABLE IF NOT EXISTS public.aisles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order int DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.aisle_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  canonical_name text NOT NULL,
  aisle_id uuid REFERENCES public.aisles(id) ON DELETE CASCADE NOT NULL,
  confidence numeric DEFAULT 1,
  source text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.ingredient_canonicals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_name text UNIQUE NOT NULL,
  default_unit_norm text,
  notes text
);

CREATE TABLE IF NOT EXISTS public.ingredient_synonyms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  synonym_text text UNIQUE NOT NULL,
  canonical_name text NOT NULL,
  confidence numeric DEFAULT 1,
  source text NOT NULL
);

CREATE TABLE IF NOT EXISTS public.ingredient_equivalences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  canonical_a text NOT NULL,
  canonical_b text NOT NULL,
  approved boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.unit_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_unit text NOT NULL,
  to_unit text NOT NULL,
  multiplier numeric NOT NULL
);

-- Shopping lists
CREATE TABLE IF NOT EXISTS public.shopping_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shopping_list_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_list_id uuid REFERENCES public.shopping_lists(id) ON DELETE CASCADE NOT NULL,
  recipe_id uuid REFERENCES public.recipes(id) ON DELETE CASCADE NOT NULL,
  servings_multiplier numeric DEFAULT 1,
  added_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shopping_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_list_id uuid REFERENCES public.shopping_lists(id) ON DELETE CASCADE NOT NULL,
  canonical_name text NOT NULL,
  qualifiers_hash text NOT NULL,
  qualifiers_json jsonb DEFAULT '{}'::jsonb,
  unit_norm text,
  quantity_total numeric,
  quantity_display text,
  aisle_id uuid REFERENCES public.aisles(id),
  status text NOT NULL DEFAULT 'needed',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shopping_item_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shopping_item_id uuid REFERENCES public.shopping_items(id) ON DELETE CASCADE NOT NULL,
  recipe_id uuid REFERENCES public.recipes(id) ON DELETE CASCADE NOT NULL,
  recipe_ingredient_id uuid REFERENCES public.recipe_ingredients(id) ON DELETE CASCADE NOT NULL,
  quantity_value numeric,
  unit_norm text,
  original_text text
);

-- Pantry
CREATE TABLE IF NOT EXISTS public.pantry_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  canonical_name text NOT NULL,
  qualifiers_hash text NOT NULL,
  qualifiers_json jsonb DEFAULT '{}'::jsonb,
  unit_norm text,
  quantity_on_hand numeric,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pantry_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pantry_item_id uuid REFERENCES public.pantry_items(id) ON DELETE CASCADE NOT NULL,
  delta_quantity numeric NOT NULL,
  reason text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Review queue
CREATE TABLE IF NOT EXISTS public.merge_review_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  shopping_list_id uuid REFERENCES public.shopping_lists(id) ON DELETE CASCADE NOT NULL,
  type text NOT NULL,
  payload_json jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz DEFAULT now(),
  resolved_at timestamptz
);

-- Indexes & constraints
CREATE INDEX IF NOT EXISTS idx_shopping_items_lookup
  ON public.shopping_items (shopping_list_id, canonical_name, qualifiers_hash, unit_norm);

-- Unique merge key for upserts
CREATE UNIQUE INDEX IF NOT EXISTS uniq_shopping_items_merge
  ON public.shopping_items (shopping_list_id, canonical_name, qualifiers_hash, unit_norm);

CREATE INDEX IF NOT EXISTS idx_pantry_lookup
  ON public.pantry_items (user_id, canonical_name, qualifiers_hash, unit_norm);

CREATE INDEX IF NOT EXISTS idx_shopping_list_recipes
  ON public.shopping_list_recipes (shopping_list_id, recipe_id);

CREATE INDEX IF NOT EXISTS idx_shopping_item_sources_item
  ON public.shopping_item_sources (shopping_item_id);

CREATE INDEX IF NOT EXISTS idx_merge_review_queue_list_status
  ON public.merge_review_queue (shopping_list_id, status);

CREATE INDEX IF NOT EXISTS idx_aisle_mappings_lookup
  ON public.aisle_mappings (user_id, canonical_name);

ALTER TABLE public.shopping_items
  DROP CONSTRAINT IF EXISTS shopping_items_status_check,
  ADD CONSTRAINT shopping_items_status_check
    CHECK (status IN ('needed', 'have', 'optional', 'bought'));

ALTER TABLE public.merge_review_queue
  DROP CONSTRAINT IF EXISTS merge_review_queue_status_check,
  ADD CONSTRAINT merge_review_queue_status_check
    CHECK (status IN ('open', 'approved', 'rejected'));

-- Updated_at triggers
CREATE TRIGGER on_shopping_lists_updated
  BEFORE UPDATE ON public.shopping_lists
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER on_shopping_items_updated
  BEFORE UPDATE ON public.shopping_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER on_pantry_items_updated
  BEFORE UPDATE ON public.pantry_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- RLS
ALTER TABLE public.shopping_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_list_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopping_item_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pantry_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pantry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aisles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aisle_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredient_canonicals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredient_synonyms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredient_equivalences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merge_review_queue ENABLE ROW LEVEL SECURITY;

-- Policies: user-owned
CREATE POLICY "Users view own shopping lists" ON public.shopping_lists
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own shopping lists" ON public.shopping_lists
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own shopping lists" ON public.shopping_lists
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own shopping lists" ON public.shopping_lists
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users view own shopping list recipes" ON public.shopping_list_recipes
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_list_recipes.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users insert own shopping list recipes" ON public.shopping_list_recipes
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_list_recipes.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users update own shopping list recipes" ON public.shopping_list_recipes
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_list_recipes.shopping_list_id AND sl.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_list_recipes.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users delete own shopping list recipes" ON public.shopping_list_recipes
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_list_recipes.shopping_list_id AND sl.user_id = auth.uid())
  );

CREATE POLICY "Users view own shopping items" ON public.shopping_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_items.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users insert own shopping items" ON public.shopping_items
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_items.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users update own shopping items" ON public.shopping_items
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_items.shopping_list_id AND sl.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_items.shopping_list_id AND sl.user_id = auth.uid())
  );
CREATE POLICY "Users delete own shopping items" ON public.shopping_items
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.shopping_lists sl WHERE sl.id = shopping_items.shopping_list_id AND sl.user_id = auth.uid())
  );

CREATE POLICY "Users view own shopping item sources" ON public.shopping_item_sources
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.shopping_items si
      JOIN public.shopping_lists sl ON sl.id = si.shopping_list_id
      WHERE si.id = shopping_item_sources.shopping_item_id AND sl.user_id = auth.uid()
    )
  );
CREATE POLICY "Users insert own shopping item sources" ON public.shopping_item_sources
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shopping_items si
      JOIN public.shopping_lists sl ON sl.id = si.shopping_list_id
      WHERE si.id = shopping_item_sources.shopping_item_id AND sl.user_id = auth.uid()
    )
  );
CREATE POLICY "Users delete own shopping item sources" ON public.shopping_item_sources
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.shopping_items si
      JOIN public.shopping_lists sl ON sl.id = si.shopping_list_id
      WHERE si.id = shopping_item_sources.shopping_item_id AND sl.user_id = auth.uid()
    )
  );

CREATE POLICY "Users view own pantry items" ON public.pantry_items
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own pantry items" ON public.pantry_items
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own pantry items" ON public.pantry_items
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own pantry items" ON public.pantry_items
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users view own pantry events" ON public.pantry_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.pantry_items pi WHERE pi.id = pantry_events.pantry_item_id AND pi.user_id = auth.uid())
  );
CREATE POLICY "Users insert own pantry events" ON public.pantry_events
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.pantry_items pi WHERE pi.id = pantry_events.pantry_item_id AND pi.user_id = auth.uid())
  );

CREATE POLICY "Users view own aisle mappings" ON public.aisle_mappings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own aisle mappings" ON public.aisle_mappings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own aisle mappings" ON public.aisle_mappings
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own aisle mappings" ON public.aisle_mappings
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users view own aisles" ON public.aisles
  FOR SELECT USING (user_id IS NULL OR auth.uid() = user_id);
CREATE POLICY "Users insert own aisles" ON public.aisles
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own aisles" ON public.aisles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own aisles" ON public.aisles
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users view own ingredient equivalences" ON public.ingredient_equivalences
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own ingredient equivalences" ON public.ingredient_equivalences
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own ingredient equivalences" ON public.ingredient_equivalences
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own ingredient equivalences" ON public.ingredient_equivalences
  FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users view own merge review queue" ON public.merge_review_queue
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own merge review queue" ON public.merge_review_queue
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own merge review queue" ON public.merge_review_queue
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own merge review queue" ON public.merge_review_queue
  FOR DELETE USING (auth.uid() = user_id);

-- Global seed tables (readable by all)
CREATE POLICY "Anyone can read ingredient canonicals" ON public.ingredient_canonicals
  FOR SELECT USING (true);
CREATE POLICY "Anyone can read ingredient synonyms" ON public.ingredient_synonyms
  FOR SELECT USING (true);
CREATE POLICY "Anyone can read unit conversions" ON public.unit_conversions
  FOR SELECT USING (true);

-- Seed data
INSERT INTO public.aisles (name, sort_order, user_id)
VALUES
  ('Produce', 1, NULL),
  ('Dairy', 2, NULL),
  ('Meat', 3, NULL),
  ('Pantry', 4, NULL),
  ('Spices', 5, NULL),
  ('Frozen', 6, NULL),
  ('Bakery', 7, NULL),
  ('Household', 8, NULL)
ON CONFLICT DO NOTHING;

INSERT INTO public.unit_conversions (from_unit, to_unit, multiplier)
VALUES
  ('tbsp', 'tsp', 3),
  ('cup', 'tbsp', 16),
  ('ml', 'l', 0.001),
  ('g', 'kg', 0.001),
  ('oz', 'lb', 0.0625)
ON CONFLICT DO NOTHING;

INSERT INTO public.ingredient_synonyms (synonym_text, canonical_name, confidence, source)
VALUES
  ('scallion', 'green onion', 1, 'seed'),
  ('green onions', 'green onion', 1, 'seed'),
  ('cilantro', 'coriander', 0.9, 'seed'),
  ('caster sugar', 'sugar', 0.6, 'seed')
ON CONFLICT DO NOTHING;
