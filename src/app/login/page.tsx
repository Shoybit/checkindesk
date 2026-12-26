import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await hasAdminSession()) redirect("/");
  return <LoginForm />;
}
