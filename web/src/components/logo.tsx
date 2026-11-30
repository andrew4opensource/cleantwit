export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect x="1" y="1" width="22" height="22" rx="6" className="fill-primary" />
      <path
        d="M7 15.5c2.2 1.4 6.4 1.6 9.5-1.8M8.5 8.5l2.5 2.5M12.5 7l1.2 3.2M16.5 8.6l-1.6 2.6"
        className="stroke-primary-foreground"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}
