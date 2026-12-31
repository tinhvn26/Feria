import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  // Share cards need absolute image URLs; the build runs where SITE_URL is set (see Dockerfile).
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3001"),
  title: { default: "Feria", template: "%s | Feria" },
  description: "Sàn thương mại điện tử Feria",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${beVietnam.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
