# I’ll Cook 4U

Metric-first personal cookbook with Supabase Auth, recipe imports, and a consolidated shopping list.

## Local development

1) Install dependencies

```bash
npm install
```

2) Create `.env.local`

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

3) Run the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Supabase setup

1) Create a Supabase project.
2) Open the SQL Editor.
3) Paste the contents of `supabase/schema.sql`.
4) Run the SQL.
5) Confirm tables exist and RLS is enabled.

## Required env vars

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Vercel deployment

1) Create a new Vercel project connected to this repo.
2) Add the required env vars in Vercel project settings.
3) Deploy.

After deployment, make sure the Supabase project has the Vercel domain in Auth redirect URLs.
