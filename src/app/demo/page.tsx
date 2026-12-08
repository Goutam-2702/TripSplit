import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { DemoLauncher } from "@/components/DemoLauncher";

export default async function DemoPage() {
  const user = await getCurrentUser();
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar user={user} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <DemoLauncher />
      </main>
    </div>
  );
}
