# I'll Cook 4U - MVP V1 Specification (Production Ready)

## 1. Architecture Summary
**I'll Cook 4U** is a Next.js (App Router) PWA backed by Supabase.
- **Frontend**: Next.js 14+, TypeScript, Tailwind, shadcn/ui.
- **Backend**: Supabase (Postgres, Auth, RLS).
- **Security Logic**: Row Level Security (RLS) ensures data isolation.
- **Importer**: Server-side parsing (Cheerio/Puppeteer implementation detailed below).
- **State**: Server Components for data fetching; Client Components for interactive forms/cooking mode.

## 2. Routes & Screens
| Route | Protected | Description |
|-------|-----------|-------------|
| `/` | No | Landing URL. Login/Signup actions. |
| `/login` | No | Supabase Auth UI. |
| `/auth/callback`| No | Auth handler. |
| `/recipes` | **Yes** | User's personal cookbook (List/Grid). |
| `/recipes/[id]` | **Yes** | Recipe Layout (Ingredients + Steps). |
| `/recipes/new` | **Yes** | Create Manual OR Import choice. |
| `/recipes/import`| **Yes** | URL Input -> Helper (Fetch) -> Editor -> Save. |
| `/recipes/[id]/edit` | **Yes** | Edit Recipe Form. |
| `/recipes/[id]/cook` | **Yes** | Full-screen guided mode. |
| `/shopping-list`| **Yes** | Consolidated ingredients view. |
| `/settings` | **Yes** | Preferences (e.g. Metric/Imperial default). |

## 3. Final Supabase Schema

### Tables

#### `profiles`
*Syncs with auth.users*
- `id`: uuid (PK, FK auth.users.id)
- `email`: text
- `preferences`: jsonb (default `{}`)
- `created_at`: timestamptz (default now())
- `updated_at`: timestamptz

#### `recipes`
- `id`: uuid (PK, default gen_random_uuid())
- `user_id`: uuid (FK profiles.id, NOT NULL)
- `title`: text (NOT NULL)
- `description`: text
- `servings`: int (default 4)
- `prep_time_minutes`: int (nullable)
- `cook_time_minutes`: int (nullable)
- `source_url`: text
- `image_url`: text
- `created_at`: timestamptz (default now())
- `updated_at`: timestamptz (default now())

#### `recipe_ingredients`
*Flexible schema for messy imports*
- `id`: uuid (PK, default gen_random_uuid())
- `recipe_id`: uuid (FK recipes.id, ON DELETE CASCADE, NOT NULL)
- `raw_text`: text (NOT NULL) - *e.g., "1 large onion, chopped"*
- `name`: text (NOT NULL) - *e.g., "onion"*
- `quantity`: numeric (nullable)
- `unit`: text (nullable)
- `section`: text - *e.g., "Sauce"*
- `order_index`: int (default 0)

#### `recipe_steps`
- `id`: uuid (PK, default gen_random_uuid())
- `recipe_id`: uuid (FK recipes.id, ON DELETE CASCADE, NOT NULL)
- `content`: text (NOT NULL)
- `timer_seconds`: int (nullable)
- `order_index`: int (default 0)

#### `shopping_list_items`
*Consolidated items*
- `id`: uuid (PK, default gen_random_uuid())
- `user_id`: uuid (FK profiles.id, NOT NULL)
- `normalized_name`: text (NOT NULL)
- `normalized_unit`: text (nullable)
- `quantity`: numeric (default 1)
- `is_checked`: boolean (default false)
- `created_at`: timestamptz (default now())
- `updated_at`: timestamptz (default now())

## 4. PASTE-READY SQL
*Copy this block into Supabase SQL Editor*

```sql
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
  servings int DEFAULT 4,
  prep_time_minutes int,
  cook_time_minutes int,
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

-- Unique index for shopping list consolidation (handling NULL units)
CREATE UNIQUE INDEX idx_shopping_list_merge 
ON shopping_list_items (user_id, normalized_name, COALESCE(normalized_unit, ''));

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
```

## 5. RLS Policy Explanation
- **Strict Ownership**: All top-level items (`recipes`, `shopping_list`) require `auth.uid() = user_id` for all operations.
- **Inheritance**: Ingredients and Steps do not have a `user_id` column. Instead, they check `EXISTS (SELECT 1 FROM recipes ...)` to verify that the parent recipe belongs to the current user.
- **Insert Safety**: The `WITH CHECK` clauses on INSERT/UPDATE ensure that a user cannot write data that they wouldn't be able to query (e.g., inserting an ingredient into another user's recipe ID).

## 6. Shopping List Merge Rules
**Unique Constraint**: `(user_id, normalized_name, normalized_unit OR '')`

*Merge Algorithm (Server Action):*
1. **Input**: Recipe Ingredients.
2. **Normalize**:
   - `name`: Lowercase, trim.
   - `unit`: Normalize common variations (e.g., "tbsp", "tablespoon" -> "tbsp"). If null/messy, treat as distinct or empty string.
3. **Upsert**:
   - Iterate through ingredients.
   - Perform `INSERT ... ON CONFLICT (user_id, ...) DO UPDATE SET quantity = shopping_list_items.quantity + EXCLUDED.quantity`.
   - If unit is mismatched (e.g. 'g' vs 'oz') and cannot be converted safely, the `normalized_unit` will differ, resulting in two separate rows (Safe fallback).

## 7. Importer Contract & Security
**Endpoint**: `POST /api/import`
**Security**:
- Require `Supabase Auth` (Session cookie or Bearer token). `401 Unauthorized` if missing.
- **Validation**:
  - URL must be valid.
  - Domain must be whitelist-checked or generic implementation with timeout (5s).
  - Max content size 5MB.
- **Strict Sanitization**:
  - **Never** return raw HTML.
  - Strip all `<script>`, `<iframe>`, `object` tags before parsing.
  - Return JSON only.
- **Flow**:
  1. User POSTs URL.
  2. Server fetches & parses (e.g. using `cheerio`).
  3. Server extracts structured data (LD-JSON priority, fallback to meta tags/selectors).
  4. Server normalizes metric units if possible.
  5. **Response**: JSON draft. **No Database Write**.
  6. Client shows reviewing form.
  7. User clicks "Save" -> Client POSTs to `/api/recipes/create`.

## 8. Build Plan Adjustments
1. **Setup**: Run the SQL block above immediately.
2. **Auth**: Verify `profiles` auto-creation on signup.
3. **Importer**: Build the `import-utils` library early to handle the "Review" step logic.
4. **Forms**: Use `react-hook-form` `useFieldArray` for ingredients, ensuring `raw_text` is populated from the import.
