import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calling Agent",
  description: "Plan, personalize, and launch AI-powered outbound phone calls"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
