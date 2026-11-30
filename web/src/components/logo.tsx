import { useId } from "react"

export function Logo({ className }: { className?: string }) {
  const id = useId()
  const tile = `${id}-t`
  const mark = `${id}-m`
  return (
    <svg viewBox="0 0 256 256" className={className} aria-hidden>
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B1E24" />
          <stop offset="1" stopColor="#0D0F12" />
        </linearGradient>
        <linearGradient id={mark} gradientUnits="userSpaceOnUse" x1="50" y1="20" x2="210" y2="244">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#7A818C" />
        </linearGradient>
      </defs>
      <rect width="256" height="256" rx="58" fill={`url(#${tile})`} />
      <rect x="1" y="1" width="254" height="254" rx="57" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="2" />
      <g fill={`url(#${mark})`} transform="translate(51.2 49.4) scale(.6)">
        <path
          fill="none"
          stroke={`url(#${mark})`}
          strokeWidth="44"
          d="M202 96A48 48 0 0 0 154 48H102A48 48 0 0 0 54 96V148A48 48 0 0 0 102 196H154A48 48 0 0 0 202 148"
        />
        <path d="M60 178L36 236L100 208Z" />
      </g>
    </svg>
  )
}
