import type { Metadata } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const source = Source_Sans_3({
  variable: "--font-source",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Lab Lifeline",
    template: "%s · Lab Lifeline",
  },
  description:
    "Hints for bootcamp lab errors, and a dashboard that shows instructors which topics to reteach.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${source.variable} ${fraunces.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={THEME_BOOT_SCRIPT} />
      </head>
      <body className="min-h-full text-ink">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
