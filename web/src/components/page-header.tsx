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
    <div data-reveal className="mb-10 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {step && <p className="mb-1.5 text-sm font-medium text-primary">{step}</p>}
        <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-[17px] leading-snug text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}
