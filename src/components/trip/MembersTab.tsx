"use client";

import React, { useState } from "react";
import {
  CalendarClock,
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
  MailPlus,
  UserCheck,
  UserMinus,
  UserX,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { UserAvatar } from "@/components/UserAvatar";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeShort } from "@/lib/utils";
import type { HydratedTripDTO, TripMemberDTO } from "@/types/trip";

export function MembersTab({
  trip,
  currentUserId,
  isAdmin,
  onTripUpdated,
}: {
  trip: HydratedTripDTO;
  currentUserId: string;
  isAdmin: boolean;
  onTripUpdated: (trip: HydratedTripDTO) => void;
}) {
  const { toast } = useToast();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"MEMBER" | "ADMIN">("MEMBER");
  const [inviting, setInviting] = useState(false);

  // Timeline / Leave modal
  const [timelineMember, setTimelineMember] = useState<TripMemberDTO | null>(
    null
  );
  const [joinedAtStr, setJoinedAtStr] = useState("");
  const [leftAtStr, setLeftAtStr] = useState("");
  const [targetStatus, setTargetStatus] = useState<"ACTIVE" | "LEFT">("LEFT");
  const [savingMember, setSavingMember] = useState(false);

  const isClosed = trip.status === "CLOSED";
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/join/${trip.inviteCode}`
      : `/join/${trip.inviteCode}`;

  const copyText = async (text: string, which: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
      toast({ title: "Copied to clipboard", type: "success" });
    } catch {
      toast({ title: "Copy failed", type: "error" });
    }
  };

  const handleInviteEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "invite_email",
          email: inviteEmail,
          role: inviteRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Invite failed", type: "error" });
        return;
      }
      setInviteEmail("");
      if (json.pendingSignup) {
        toast({
          title: "Invite code created",
          description: json.message,
          type: "info",
        });
      } else {
        toast({ title: "Member added to trip!", type: "success" });
        const refreshed = await fetch(`/api/trips/${trip.id}`);
        const refreshedJson = await refreshed.json();
        if (refreshed.ok) onTripUpdated(refreshedJson.trip);
      }
    } finally {
      setInviting(false);
    }
  };

  const openTimelineModal = (
    member: TripMemberDTO,
    defaultStatus: "ACTIVE" | "LEFT"
  ) => {
    setTimelineMember(member);
    setTargetStatus(defaultStatus);
    setJoinedAtStr(new Date(member.joinedAt).toISOString().slice(0, 16));
    setLeftAtStr(
      member.leftAt
        ? new Date(member.leftAt).toISOString().slice(0, 16)
        : new Date().toISOString().slice(0, 16)
    );
  };

  const handleSaveTimeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timelineMember) return;
    setSavingMember(true);
    try {
      const isSelfLeave = !isAdmin && timelineMember.userId === currentUserId;
      const body = isSelfLeave
        ? {
            status: "LEFT",
            leftAt: leftAtStr ? new Date(leftAtStr).toISOString() : undefined,
            expectedVersion: trip.version,
          }
        : {
            status: targetStatus,
            joinedAt: joinedAtStr
              ? new Date(joinedAtStr).toISOString()
              : undefined,
            leftAt:
              targetStatus === "LEFT" && leftAtStr
                ? new Date(leftAtStr).toISOString()
                : null,
            expectedVersion: trip.version,
          };

      const res = await fetch(
        `/api/trips/${trip.id}/members/${timelineMember.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.error || "Update failed", type: "error" });
        return;
      }
      onTripUpdated(json.trip);
      setTimelineMember(null);
      toast({ title: "Member timeline updated", type: "success" });
    } finally {
      setSavingMember(false);
    }
  };

  const handleRoleToggle = async (member: TripMemberDTO) => {
    const nextRole = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    const res = await fetch(`/api/trips/${trip.id}/members/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: nextRole,
        expectedVersion: trip.version,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: json.error || "Role update failed", type: "error" });
      return;
    }
    onTripUpdated(json.trip);
    toast({
      title: `${member.user.name} is now ${nextRole}`,
      type: "success",
    });
  };

  const handleRemoveMember = async (member: TripMemberDTO) => {
    const res = await fetch(`/api/trips/${trip.id}/members/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "REMOVED",
        expectedVersion: trip.version,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: json.error || "Remove failed", type: "error" });
      return;
    }
    onTripUpdated(json.trip);
    toast({ title: `Removed ${member.user.name}`, type: "info" });
  };

  return (
    <div className="space-y-6">
      {/* Invitation Banner */}
      <Card className="border-blue-200/80 bg-gradient-to-br from-blue-50/70 via-white to-orange-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Link2 className="h-5 w-5 text-blue-600" />
            Invite Friends to Collaborate
          </CardTitle>
          <p className="text-sm text-slate-600">
            Anyone joining mid-trip via this link automatically gets their join
            timestamp recorded and is protected from earlier expenses.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Join Code
                </p>
                <p className="font-mono text-base font-extrabold tracking-widest text-slate-900">
                  {trip.inviteCode}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyText(trip.inviteCode, "code")}
              >
                {copiedCode ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                Copy Code
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Shareable Link
                </p>
                <p className="truncate font-mono text-xs font-medium text-slate-700">
                  {shareUrl}
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => copyText(shareUrl, "link")}
              >
                {copiedLink ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                Copy Link
              </Button>
            </div>
          </div>

          {isAdmin && !isClosed && (
            <form
              onSubmit={handleInviteEmail}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70"
            >
              <Input
                type="email"
                required
                placeholder="Add registered user by email..."
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="flex-1 min-w-[220px]"
              />
              <Select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as "MEMBER" | "ADMIN")
                }
                className="w-auto"
              >
                <option value="MEMBER">Member</option>
                <option value="ADMIN">Admin</option>
              </Select>
              <Button type="submit" disabled={inviting}>
                {inviting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MailPlus className="h-4 w-4" />
                )}
                Add / Invite
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Member Directory & Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Trip Members ({trip.members.filter((m) => m.status !== "REMOVED").length})
          </CardTitle>
          <p className="text-sm text-slate-500">
            Track join dates, departure timestamps for early leavers, and roles.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {trip.members.map((m) => {
            const isSelf = m.userId === currentUserId;
            return (
              <div
                key={m.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={m.user.name}
                    avatarUrl={m.user.avatarUrl}
                    avatarColor={m.user.avatarColor}
                    size="md"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900">
                        {m.user.name}
                      </span>
                      {isSelf && <Badge variant="default">You</Badge>}
                      {m.role === "ADMIN" ? (
                        <Badge variant="navy">
                          <Crown className="h-3 w-3 text-orange-400" />
                          Trip Admin
                        </Badge>
                      ) : (
                        <Badge variant="blue">Member</Badge>
                      )}
                      {m.status === "ACTIVE" && (
                        <Badge variant="green">Active</Badge>
                      )}
                      {m.status === "LEFT" && (
                        <Badge variant="amber">Left Early / Inactive</Badge>
                      )}
                      {m.status === "REMOVED" && (
                        <Badge variant="rose">Removed</Badge>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{m.user.email}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
                        Joined: {formatDateTimeShort(m.joinedAt)}
                      </span>
                      {m.leftAt && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          · Left: {formatDateTimeShort(m.leftAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isClosed && m.status !== "REMOVED" && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(isAdmin || isSelf) && m.status === "ACTIVE" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openTimelineModal(m, "LEFT")}
                      >
                        <UserMinus className="h-3.5 w-3.5 text-amber-600" />
                        {isSelf && !isAdmin ? "Leave Trip" : "Mark Left / Dates"}
                      </Button>
                    )}

                    {isAdmin && m.status === "LEFT" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openTimelineModal(m, "ACTIVE")}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Reactivate
                      </Button>
                    )}

                    {isAdmin && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRoleToggle(m)}
                        >
                          {m.role === "ADMIN" ? "Make Member" : "Make Admin"}
                        </Button>
                        {!isSelf && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveMember(m)}
                            className="text-rose-600 hover:bg-rose-50"
                            title="Remove member"
                          >
                            <UserX className="h-4 w-4" />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Member Join / Departure Timeline Modal */}
      <Modal
        open={Boolean(timelineMember)}
        onOpenChange={(o) => !o && setTimelineMember(null)}
        title={`Membership Timeline: ${timelineMember?.user.name ?? ""}`}
        description="Expenses dated before join time or after departure time automatically exclude this member unless explicitly overridden by an Admin."
      >
        <form onSubmit={handleSaveTimeline} className="space-y-4">
          {isAdmin && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Membership Status
                </label>
                <Select
                  value={targetStatus}
                  onChange={(e) =>
                    setTargetStatus(e.target.value as "ACTIVE" | "LEFT")
                  }
                >
                  <option value="ACTIVE">Active on Trip</option>
                  <option value="LEFT">Left Early / Inactive</option>
                </Select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Joined At
                </label>
                <Input
                  type="datetime-local"
                  value={joinedAtStr}
                  onChange={(e) => setJoinedAtStr(e.target.value)}
                />
              </div>
            </>
          )}

          {(targetStatus === "LEFT" || !isAdmin) && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Departure / Left At Timestamp
              </label>
              <Input
                type="datetime-local"
                required
                value={leftAtStr}
                onChange={(e) => setLeftAtStr(e.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTimelineMember(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingMember}>
              {savingMember && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Timeline
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
