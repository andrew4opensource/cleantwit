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

export function SiteHeader() {
  const pathname = usePathname()
  return (
    <header className="sticky top-0 z-20 border-b border-border/60 bg-background/70 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <Logo className="size-6" />
          cleantwit
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto text-sm">
          {STEPS.map((step, i) => {
            const active = pathname.startsWith(step.href)
            return (
              <Link
                key={step.href}
                href={step.href}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2.5 py-1.5 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                  active && "bg-muted text-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid size-4 place-items-center rounded-full border text-[10px] tabular-nums",
                    active ? "border-primary text-primary" : "border-border",
                  )}
                >
                  {i + 1}
                </span>
                {step.label}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
