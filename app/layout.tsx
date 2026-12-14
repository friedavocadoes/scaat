import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ServiceWorkerRegistrar } from "@/components/pwa/service-worker-registrar";
import { SecretiveGuard } from "@/components/SecretiveGuard";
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
  title: "Scaat · Private messages",
  description:
    "A private, invite-only, end-to-end encrypted chat for the people you trust.",
  applicationName: "Scaat",
  robots: { index: false, follow: false },
  manifest: "/manifests/scaat.json",
  appleWebApp: {
    capable: true,
    title: "Scaat",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/icons/scaat-apple-touch.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-background text-foreground">
        <ServiceWorkerRegistrar />
        <SecretiveGuard />
        {children}
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{
            style: {
              background: "#141417",
              border: "1px solid #1f1f23",
              color: "#f5f5f7",
            },
          }}
        />
      </body>
    </html>
  );
}
