import { ShoppingListsClient } from "@/components/shopping/shopping-lists-client";

export default function ShoppingListsPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="space-y-2">
        <h1 className="font-display text-4xl text-amber-950">Shopping lists</h1>
        <p className="text-sm text-amber-700">
          Build shopping lists from multiple recipes and keep them organized.
        </p>
      </header>

      <div className="mt-8">
        <ShoppingListsClient />
      </div>
    </main>
  );
}
