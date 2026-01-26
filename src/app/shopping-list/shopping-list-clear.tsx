"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function ClearCheckedButton() {
  const router = useRouter();

  const handleClear = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.from("shopping_list_items").delete().eq("is_checked", true);
    router.refresh();
  };

  return (
    <Button variant="secondary" onClick={handleClear}>
      Clear checked
    </Button>
  );
}
