import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { SmartRouteExplorer } from "@/components/trip/SmartRouteExplorer";

export default async function ExplorePage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Smart Route, Fuel &amp; Fare Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compare OpenStreetMap shortest vs. fastest road paths, petrol
            consumption, flight &amp; bus fares, and all Indian Railways train
            classes with IRCTC booking.
          </p>
        </div>

        <SmartRouteExplorer
          initialFrom="Delhi"
          initialTo="Jaipur"
          defaultGroupSize={4}
        />
      </main>
    </div>
  );
}
