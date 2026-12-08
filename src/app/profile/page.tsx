import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { ProfileForm } from "@/components/ProfileForm";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/profile");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Your Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          Customize how your name and avatar appear across shared trips.
        </p>
        <div className="mt-6">
          <ProfileForm user={user} />
        </div>
      </main>
    </div>
  );
}
