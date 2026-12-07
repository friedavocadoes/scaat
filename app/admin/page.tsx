import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { SplashLoader } from "@/components/loader";
import { createClient } from "@/lib/supabase/server";

async function AdminGate() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/");

  const { data: isGod, error } = await supabase.rpc("is_god_admin");
  if (error || isGod !== true) redirect("/");

  return <AdminDashboard />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<SplashLoader label="Checking clearance" />}>
      <AdminGate />
    </Suspense>
  );
}
