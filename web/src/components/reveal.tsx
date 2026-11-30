"use client"

import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { useRef, type ReactNode } from "react"

gsap.registerPlugin(useGSAP)

export function Reveal({
  children,
  className,
  stagger = 0.06,
  y = 14,
}: {
  children: ReactNode
  className?: string
  stagger?: number
  y?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-reveal]", {
          opacity: 0,
          y,
          duration: 0.6,
          ease: "power3.out",
          stagger,
          clearProps: "opacity,transform",
        })
      })
      return () => mm.revert()
    },
    { scope: ref },
  )
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
