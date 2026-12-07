import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/club/ui";
import "./club.css";

export const metadata: Metadata = {
  title: "Club Night",
  description: "Club night doubles and singles: check in, live courts, scores and leaderboards.",
};

export const viewport: Viewport = { themeColor: "#0f2f57", width: "device-width", initialScale: 1 };

export default function ClubLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="club">
      {children}
      <Toaster />
    </div>
  );
}
