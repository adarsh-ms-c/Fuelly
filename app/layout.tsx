import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Indian Oil Fuelly — Fuel delivered to you",
  description: "Indian Oil Fuelly delivers quality fuel to your doorstep, workplace, or wherever your day takes you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
