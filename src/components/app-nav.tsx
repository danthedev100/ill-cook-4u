"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const HIDDEN_PATHS = ["/login", "/"];

export function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const hideNav =
    HIDDEN_PATHS.includes(pathname) ||
    pathname.startsWith("/recipes/") && pathname.endsWith("/cook");

  if (hideNav) {
    return null;
  }

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <nav className="sticky top-0 z-40 w-full border-b border-amber-100/80 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/recipes" className="font-display text-2xl text-amber-950">
          I&apos;ll Cook 4U
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/recipes" className="text-sm font-semibold text-amber-900">
            Recipes
          </Link>
          <Link href="/shopping-lists" className="text-sm font-semibold text-amber-900">
            Shopping List
          </Link>
          <Link href="/settings" className="text-sm font-semibold text-amber-900">
            Settings
          </Link>
          <Button variant="ghost" onClick={handleSignOut}>
            Sign out
          </Button>
        </div>
      </div>
    </nav>
  );
}
