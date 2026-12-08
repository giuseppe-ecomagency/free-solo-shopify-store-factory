import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Free Solo · Store Factory",
  description: "Generazione di anteprime e-commerce Shopify-native",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
