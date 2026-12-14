import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Stocks",
  description: "Markets, watchlists and quotes.",
  applicationName: "Stocks",
  manifest: "/manifests/stocks.json",
  appleWebApp: {
    capable: true,
    title: "Stocks",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/stocks-apple-touch.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function MarketsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
