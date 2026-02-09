import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "זיהוי שיר בזמזום",
  description: "זמזם והכר שיר עם ACRCloud",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="he" dir="rtl">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
