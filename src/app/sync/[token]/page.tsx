import type { Metadata } from "next";
import { ReviewerView } from "@/components/ReviewerView";

export const metadata: Metadata = {
  title: "Reviewer View",
  description: "Review daily project check-ins, approve progress, suggest a new meeting time, or leave a quick note.",
  robots: { index: false, follow: false },
};

export default async function SyncPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ReviewerView token={token} />;
}
