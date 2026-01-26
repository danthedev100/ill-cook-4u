import { ShoppingListDetailClient } from "@/components/shopping/shopping-list-detail-client";

export default async function ShoppingListDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <ShoppingListDetailClient listId={id} />
    </main>
  );
}
