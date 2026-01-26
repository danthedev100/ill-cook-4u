"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const authSchema = z.object({
  email: z.string().email("Enter a valid email."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type AuthValues = z.infer<typeof authSchema>;

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AuthValues>({
    resolver: zodResolver(authSchema),
  });

  const onSubmit = async (values: AuthValues) => {
    setLoading(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();

    const response =
      mode === "signin"
        ? await supabase.auth.signInWithPassword(values)
        : await supabase.auth.signUp(values);

    if (response.error) {
      setError(response.error.message);
      setLoading(false);
      return;
    }

    router.push("/recipes");
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-64px)] max-w-3xl items-center justify-center px-6 py-16">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="font-display text-3xl">
            {mode === "signin" ? "Welcome back" : "Create your cookbook"}
          </CardTitle>
          <CardDescription>
            Use your email and password to {mode === "signin" ? "sign in" : "sign up"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="you@example.com" {...register("email")} />
              {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" {...register("password")} />
              {errors.password && (
                <p className="text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Working..." : mode === "signin" ? "Sign in" : "Sign up"}
            </Button>
          </form>
          <div className="flex items-center justify-between text-sm text-amber-800">
            <span>
              {mode === "signin" ? "New here?" : "Already have an account?"}
            </span>
            <button
              className="font-semibold text-amber-900"
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin" ? "Create one" : "Sign in"}
            </button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
