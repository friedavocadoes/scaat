import type { Metadata } from "next";

import { UsernameLogin } from "@/components/auth/username-login";

export const metadata: Metadata = {
  title: "Username login · Scaat",
  description: "Sign in to Scaat with your username and 6-digit code.",
};

export default function LoginPage() {
  return <UsernameLogin />;
}
