import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { SiteHeader } from "@/components/site-header"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

export const metadata: Metadata = {
  title: { default: "cleantwit: find the tweets you'd regret", template: "%s · cleantwit" },
  description: "Find the tweets you'd regret. Runs locally, read-only.",
  openGraph: {
    title: "cleantwit: find the tweets you'd regret",
    description: "Find the tweets you'd regret. Runs locally, read-only.",
    siteName: "cleantwit",
  },
  twitter: { card: "summary_large_image", title: "cleantwit: find the tweets you'd regret" },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="relative flex min-h-full flex-col">
        <SiteHeader />
        <main className="relative mx-auto w-full max-w-5xl flex-1 px-4 pt-12 pb-24 sm:px-6">{children}</main>
        <footer className="relative mx-auto w-full max-w-5xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
          Runs on your machine. Read-only: cleantwit never posts, likes, or deletes. Not affiliated with X Corp.
        </footer>
        <Toaster theme="dark" />
      </body>
    </html>
  )
}
