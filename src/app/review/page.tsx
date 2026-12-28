import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReviewerView } from "@/components/ReviewerView";
import { getSession } from "@/lib/auth";
import { getReviewerStateForSession } from "@/lib/store";

export const metadata: Metadata = {
  title: "Reviewer Workspace",
  description: "Review project check-ins, meeting requests, and assigned projects.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const data = await getReviewerStateForSession(session.name);
  return <ReviewerView initialData={data} />;
}
