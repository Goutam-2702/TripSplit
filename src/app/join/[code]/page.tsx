import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { JoinTripClient } from "@/components/JoinTripClient";

export default async function JoinWithCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const user = await getCurrentUser();
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="px-4 py-14 sm:px-6">
        <JoinTripClient
          initialCode={decodeURIComponent(code)}
          isAuthenticated={Boolean(user)}
        />
      </main>
    </div>
  );
}
