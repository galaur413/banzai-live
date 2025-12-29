import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Banzai Live | North Shore Skatepark Conditions",
  description: "Real-time, AI-verified skatepark conditions for Banzai Skatepark in Haleiwa, HI. Check if it's dry before you drive.",
  openGraph: {
    title: "Banzai Live | Is it dry?",
    description: "Crowdsourced, AI-verified live status for Banzai Skatepark.",
    url: "https://banzailive.com",
    siteName: "Banzai Live",
    images: [
      {
        url: "/og-image.png", // We should create this asset
        width: 1200,
        height: 630,
        alt: "Banzai Live Skatepark Status",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Banzai Live | North Shore Skatepark Status",
    description: "Real-time conditions for Banzai Skatepark. AI-verified visual proof.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}
