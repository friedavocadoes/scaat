import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Stocks",
  description: "Markets, watchlists and quotes.",
  applicationName: "Stocks",
  manifest: "/manifests/stocks.json",
  appleWebApp: {
    capable: true,
    title: "Stocks",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/icons/stocks-apple-touch.png",
  },
};

export default function MarketsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
