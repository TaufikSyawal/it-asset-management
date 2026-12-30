import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/frontend/components/ui/ToastProvider";

export const metadata: Metadata = {
  title: "IT Asset Management System | GMD · GMC · TEL · RCI",
  description: "Enterprise IT Hardware & Asset Inventory Management System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#F5F5F5] text-[#171717] font-sans antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
