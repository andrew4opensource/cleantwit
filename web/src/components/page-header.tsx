import type { ReactNode } from "react"

export function PageHeader({
  step,
  title,
  description,
  action,
}: {
  step?: string
  title: string
  description: ReactNode
  action?: ReactNode
}) {
  return (
    <div data-reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {step && <p className="mb-2 font-mono text-xs tracking-widest text-primary uppercase">{step}</p>}
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}
