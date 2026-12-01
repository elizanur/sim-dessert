import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sweetly — Homemade Dessert",
  description:
    "Dessert rumahan fresh setiap hari — tersedia Ready Stand, Delivery, dan Pre-Order per batch.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
