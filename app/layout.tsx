import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CARDINAL CONTEXT — structured project memory for AI systems",
  description:
    "Manage, version and transfer project context between ChatGPT, Claude, Gemini and Codex.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
