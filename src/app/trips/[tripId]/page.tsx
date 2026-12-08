import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getHydratedTrip } from "@/lib/trips/trip-service";
import { Navbar } from "@/components/Navbar";
import { TripWorkspaceClient } from "@/components/trip/TripWorkspaceClient";
import type { HydratedTripDTO, TripMemberDTO } from "@/types/trip";

export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/trips/${tripId}`)}`);
  }

  const membership = await prisma.tripMember.findUnique({
    where: {
      tripId_userId: {
        tripId,
        userId: user.id,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          avatarColor: true,
        },
      },
    },
  });

  if (!membership || membership.status === "REMOVED") {
    notFound();
  }

  const trip = await getHydratedTrip(tripId);
  if (!trip) {
    notFound();
  }

  // Serialize Dates cleanly for client props
  const serializedTrip: HydratedTripDTO = JSON.parse(JSON.stringify(trip));
  const serializedMember: TripMemberDTO = JSON.parse(
    JSON.stringify(membership)
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl p-8 text-sm text-slate-500">
            Loading trip workspace...
          </div>
        }
      >
        <TripWorkspaceClient
          initialTrip={serializedTrip}
          currentMember={serializedMember}
          currentUserId={user.id}
        />
      </Suspense>
    </div>
  );
}
