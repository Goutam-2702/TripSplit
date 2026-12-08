"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/UserAvatar";
import { useToast } from "@/components/ui/toast";

const PRESET_COLORS = [
  "#2563EB",
  "#EA580C",
  "#0D9488",
  "#7C3AED",
  "#DB2777",
  "#059669",
  "#0B192C",
];

export function ProfileForm({
  user,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState(user.name);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? "");
  const [avatarColor, setAvatarColor] = useState(user.avatarColor);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
          avatarColor,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Update failed", type: "error" });
        return;
      }
      toast({ title: "Profile updated", type: "success" });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-4">
        <UserAvatar
          name={name || user.name}
          avatarUrl={avatarUrl || null}
          avatarColor={avatarColor}
          size="lg"
        />
        <div>
          <CardTitle>{name || user.name}</CardTitle>
          <p className="text-sm text-slate-500">{user.email}</p>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="profile-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Display Name
            </label>
            <Input
              id="profile-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Email (Read-only)
            </label>
            <Input id="profile-email" value={user.email} disabled />
          </div>

          <div>
            <label
              htmlFor="profile-avatar-url"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Avatar Image URL (Optional)
            </label>
            <Input
              id="profile-avatar-url"
              type="url"
              placeholder="https://example.com/avatar.jpg"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Badge Color
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Select badge color">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select color ${color}`}
                  aria-pressed={avatarColor === color}
                  onClick={() => setAvatarColor(color)}
                  style={{ backgroundColor: color }}
                  className={`h-8 w-8 rounded-full transition cursor-pointer ${
                    avatarColor === color
                      ? "ring-2 ring-slate-900 ring-offset-2 scale-110"
                      : "opacity-80 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Changes
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
