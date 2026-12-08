import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { CreateTripForm } from "@/components/CreateTripForm";

export default async function NewTripPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/trips/new");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Create a New Group Trip
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Set your origin, destination, dates, and currency. You can insert any
          number of intermediate stops and invite friends right after.
        </p>
        <div className="mt-6">
          <CreateTripForm />
        </div>
      </main>
    </div>
  );
}
