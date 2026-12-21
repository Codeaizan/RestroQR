import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "restroQR · Restaurant service", template: "%s · restroQR" },
  description: "A shared workspace for restaurant seating, ordering, service, and checkout.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
