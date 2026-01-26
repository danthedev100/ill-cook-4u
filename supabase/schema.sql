-- 1. Extensions & Utilities
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Function to handle updated_at
CREATE OR REPLACE FUNCTION handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Create Tables
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  preferences jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  description text,
  author text,
  servings int DEFAULT 4,
  prep_time_minutes int,
  cook_time_minutes int,
  total_time_minutes int,
  source_url text,
  image_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE recipe_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id uuid REFERENCES recipes(id) ON DELETE CASCADE NOT NULL,
  raw_text text NOT NULL,
  name text NOT NULL,
  quantity numeric,
  unit text,
  section text,
  order_index int DEFAULT 0
);

CREATE TABLE recipe_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_id uuid REFERENCES recipes(id) ON DELETE CASCADE NOT NULL,
  content text NOT NULL,
  timer_seconds int,
  order_index int DEFAULT 0
);

CREATE TABLE shopping_list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  normalized_name text NOT NULL,
  normalized_unit text,
  quantity numeric,
  is_checked boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 3. Indexes & Constraints
CREATE INDEX idx_recipes_user ON recipes(user_id);
CREATE INDEX idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id);
CREATE INDEX idx_recipe_steps_recipe ON recipe_steps(recipe_id);
CREATE INDEX idx_shopping_list_user ON shopping_list_items(user_id);

-- Unique index for shopping list consolidation (real columns only)
CREATE UNIQUE INDEX idx_shopping_list_merge
ON shopping_list_items (user_id, normalized_name, normalized_unit);

-- 4. Triggers
-- Profiles: Auto-create on Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Updated At Triggers
CREATE TRIGGER on_profiles_updated BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_recipes_updated BEFORE UPDATE ON recipes
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_shopping_list_updated BEFORE UPDATE ON shopping_list_items
  FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

-- 5. Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipe_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE shopping_list_items ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies (STRICT & PRODUCTION READY)

-- PROFILES
CREATE POLICY "Users view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- RECIPES
CREATE POLICY "Users view own recipes" ON recipes
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own recipes" ON recipes
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own recipes" ON recipes
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own recipes" ON recipes
  FOR DELETE USING (auth.uid() = user_id);

-- RECIPE INGREDIENTS (Inherited Access)
CREATE POLICY "Users view own ingredients" ON recipe_ingredients
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_ingredients.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users insert own ingredients" ON recipe_ingredients
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_ingredients.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users update own ingredients" ON recipe_ingredients
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_ingredients.recipe_id AND user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_ingredients.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users delete own ingredients" ON recipe_ingredients
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_ingredients.recipe_id AND user_id = auth.uid())
  );

-- RECIPE STEPS (Inherited Access)
CREATE POLICY "Users view own steps" ON recipe_steps
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_steps.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users insert own steps" ON recipe_steps
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_steps.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users update own steps" ON recipe_steps
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_steps.recipe_id AND user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_steps.recipe_id AND user_id = auth.uid())
  );

CREATE POLICY "Users delete own steps" ON recipe_steps
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM recipes WHERE id = recipe_steps.recipe_id AND user_id = auth.uid())
  );

-- SHOPPING LIST
CREATE POLICY "Users view own shopping list" ON shopping_list_items
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own shopping list" ON shopping_list_items
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own shopping list" ON shopping_list_items
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own shopping list" ON shopping_list_items
  FOR DELETE USING (auth.uid() = user_id);
