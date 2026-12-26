import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";

export const metadata: Metadata = {
  title: {
    default: "CheckInDesk — Daily check-ins, reviewed and synced",
    template: "%s · CheckInDesk",
  },
  description:
    "CheckInDesk turns daily project check-ins into a reviewable timeline with next-meeting sync, approvals, and a private reviewer view.",
  applicationName: "CheckInDesk",
};

export const viewport: Viewport = {
  themeColor: "#09090B",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="min-h-dvh bg-canvas font-sans text-zinc-100 antialiased selection:bg-indigo-500/35 selection:text-white"
      >
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
