import type { Metadata } from "next";
import "./globals.css";
import DeskNavigation from "./DeskNavigation";

export const metadata: Metadata = {
  title: "Retention Desk · Reward & Performance Platform",
  description:
    "Retention performance and bonus explanations across H1, the H2 design preview, and Q3 2026.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <DeskNavigation />
        <div className="desk-content">{children}</div>
      </body>
    </html>
  );
}
