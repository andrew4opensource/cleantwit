import Link from "next/link"
import { AppWindow, ArrowRight, ListChecks, Play, Table2 } from "lucide-react"
import { Reveal } from "@/components/reveal"
import { SweepHeadline } from "@/components/sweep-headline"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const steps = [
  { href: "/setup", icon: AppWindow, title: "Connect Chrome", body: "Start a debug Chrome with its own profile and log into x.com once." },
  { href: "/queries", icon: ListChecks, title: "Build queries", body: "Pick word lists in English or Indonesian, add your own, set a date range." },
  { href: "/run", icon: Play, title: "Run the search", body: "cleantwit drives X search in your browser and streams what it finds." },
  { href: "/results", icon: Table2, title: "Review results", body: "Filter, sort, open each tweet, and export the ones you want gone." },
]

export default function Home() {
  return (
    <Reveal className="space-y-16">
      <section className="pt-8 sm:pt-16">
        <p data-reveal className="mb-4 font-mono text-xs tracking-widest text-primary uppercase">
          Local · read-only · open source
        </p>
        <SweepHeadline />
        <p data-reveal className="mt-5 max-w-xl text-lg text-muted-foreground">
          cleantwit searches your own X history through the Chrome you&apos;re already logged into,
          and hands you a clean list of tweets worth deleting. Nothing leaves your machine.
        </p>
        <div data-reveal className="mt-8 flex flex-wrap gap-3">
          <Link href="/setup" className={cn(buttonVariants({ size: "lg" }), "px-4")}>
            Get started <ArrowRight />
          </Link>
          <Link href="/results" className={cn(buttonVariants({ size: "lg", variant: "outline" }), "px-4")}>
            View past runs
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {steps.map((step, i) => (
          <Link
            key={step.href}
            href={step.href}
            data-reveal
            className="group relative overflow-hidden rounded-xl border bg-card/60 p-5 transition-colors hover:border-primary/40 hover:bg-card"
          >
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-muted text-primary">
                <step.icon className="size-4" />
              </span>
              <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
            </div>
            <h2 className="mt-4 font-medium">{step.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
            <ArrowRight className="absolute top-5 right-5 size-4 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
          </Link>
        ))}
      </section>
    </Reveal>
  )
}
