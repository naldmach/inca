import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "InCA Homes | Condo stays you book direct",
    template: "%s | InCA Homes",
  },
  description:
    "Comfortable condo stays in Metro Manila and Pampanga. Book directly with the host and pay by bank transfer or e-wallet.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={cn(inter.variable, fraunces.variable)}>
      <body className="min-h-screen font-sans">
        <Navbar />
        <main className="relative flex min-h-screen flex-col">
          <div className="flex-1">{children}</div>
        </main>
        <Footer />
      </body>
    </html>
  );
}
