"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

export function JoinTripClient({
  initialCode = "",
  isAuthenticated,
}: {
  initialCode?: string;
  isAuthenticated: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/join/${code.trim()}`)}`);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/trips/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: code.trim().toUpperCase() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not join trip.");
        return;
      }
      toast({
        title: json.alreadyMember
          ? `Opened ${json.trip.name}`
          : `Joined ${json.trip.name}!`,
        description: json.alreadyMember
          ? "You are already a member of this trip."
          : "Your join timestamp has been recorded for expense splitting.",
        type: "success",
      });
      router.push(`/trips/${json.trip.id}`);
      router.refresh();
    } catch {
      setError("Network error while joining trip.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Ticket className="h-5 w-5" />
        </div>
        <CardTitle className="text-xl">Join a Group Trip</CardTitle>
        <CardDescription>
          Enter the trip invitation code shared by your Trip Admin. Your exact
          join timestamp will be recorded automatically.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleJoin} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Invite Code
            </label>
            <Input
              required
              className="font-mono text-base uppercase tracking-widest"
              placeholder="e.g. RAJ-DEMO6"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading || !code.trim()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isAuthenticated ? "Join Trip Now" : "Sign in to Join Trip"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        {!isAuthenticated && (
          <p className="mt-4 text-center text-xs text-slate-500">
            Don&apos;t have an account yet?{" "}
            <Link
              href={`/register?next=${encodeURIComponent(code ? `/join/${code}` : "/join")}`}
              className="font-semibold text-blue-600 hover:underline"
            >
              Register here
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
