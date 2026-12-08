import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { AiAssistantPanel } from "@/components/trip/AiAssistantPanel";

export default async function AiPlannerPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            TripSplit AI — Smart Planner &amp; Cost Optimizer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate a complete multi-stop group trip plan, discover hidden
            attractions &amp; local food, or ask route and budget-optimization
            doubts.
          </p>
        </div>

        <AiAssistantPanel
          isAuthenticated={Boolean(user)}
          showFullPlanner={true}
        />
      </main>
    </div>
  );
}
