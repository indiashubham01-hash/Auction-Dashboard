import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MLV Tournament Cricket Auction · MLV PG Service & Mess",
  description:
    "Real-time Velvet Podium cricket player auction platform for Parmeshwar Niwas, Shiv Niwas, Ganesh Niwas, Kartikeya Niwas, and Shankar Niwas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0b0918] text-[#f6f1e2] antialiased">
        {children}
      </body>
    </html>
  );
}
