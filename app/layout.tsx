import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Oxshott Tennis Club · Club Night",
  description: "Club night draw, check-in, live scores and leaderboards.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
