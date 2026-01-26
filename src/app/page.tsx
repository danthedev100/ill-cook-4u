import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Home() {
  return (
    <main className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10">
        <div className="absolute -left-20 top-10 h-80 w-80 rounded-full bg-amber-200/40 blur-3xl" />
        <div className="absolute right-10 top-40 h-96 w-96 rounded-full bg-orange-200/40 blur-3xl" />
      </div>
      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-6">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-amber-700">
              Cozy kitchen companion
            </p>
            <h1 className="font-display text-4xl leading-tight text-amber-950 sm:text-5xl">
              Cook with confidence, shop with clarity.
            </h1>
            <p className="max-w-xl text-lg text-amber-800">
              I&apos;ll Cook 4U keeps your favorite recipes tidy, converts everything
              to metric, and builds a smart shopping list you can trust.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/login">Sign in to start</Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/login">Create account</Link>
              </Button>
            </div>
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="font-display">Import &amp; Review</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-700">
                  Paste a recipe URL, review the ingredients, and save only when it
                  feels right.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="font-display">Metric-first cooking</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-700">
                  Automatic conversions show grams and milliliters by default,
                  while keeping the original text for reference.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="font-display">One tidy shopping list</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-700">
                  Consolidated ingredients with big, friendly checkboxes so you
                  never miss an item.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
    </main>
  );
}
