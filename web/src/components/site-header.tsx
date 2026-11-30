"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Logo } from "./logo"

export const STEPS = [
  { href: "/setup", label: "Setup" },
  { href: "/queries", label: "Queries" },
  { href: "/run", label: "Run" },
  { href: "/results", label: "Results" },
] as const

const EXTRA = [{ href: "/import", label: "Import" }] as const

export function SiteHeader() {
  const pathname = usePathname()
  return (
    <header className="glass sticky top-0 z-20 border-b border-border bg-background/72">
      <div className="mx-auto flex h-12 w-full max-w-5xl items-center justify-between gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Logo className="size-6" />
          <span className="max-sm:sr-only">cleantwit</span>
        </Link>
        <nav aria-label="Steps" className="flex items-center gap-0.5 overflow-x-auto rounded-full bg-muted/70 p-0.5 text-[13px]">
          {[...STEPS, ...EXTRA].map((step) => {
            const active = pathname.startsWith(step.href)
            return (
              <Link
                key={step.href}
                aria-current={active ? "page" : undefined}
                href={step.href}
                className={cn(
                  "flex min-h-8 items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap sm:px-3 text-muted-foreground transition-colors hover:text-foreground",
                  active && "bg-foreground/12 font-medium text-foreground shadow-sm",
                )}
              >
                {step.label}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
