import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/auth";
import { OwnerWorkspace } from "@/components/OwnerWorkspace";

// The header shows the current Dhaka date; render per request so build-time
// static HTML never goes stale when the calendar day advances.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!(await hasAdminSession())) redirect("/login");
  return <OwnerWorkspace />;
}
