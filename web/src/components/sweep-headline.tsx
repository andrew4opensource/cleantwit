"use client"

import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { useRef } from "react"

gsap.registerPlugin(useGSAP)

export function SweepHeadline() {
  const ref = useRef<HTMLHeadingElement>(null)
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ delay: 0.35 })
          .fromTo(".strike", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power2.inOut" })
          .to(".regret", { opacity: 0.35, duration: 0.3 }, "<0.3")
          .from(".clean", { opacity: 0, y: 10, duration: 0.5, ease: "power3.out" }, "-=0.1")
      })
      return () => mm.revert()
    },
    { scope: ref },
  )
  return (
    <h1 ref={ref} data-reveal className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
      Find the tweets you&apos;d{" "}
      <span className="relative inline-block">
        <span className="regret motion-reduce:opacity-35">regret</span>
        <span
          aria-hidden
          className="strike absolute top-1/2 left-0 h-[0.09em] w-full origin-left bg-primary"
        />
      </span>{" "}
      <span className="clean text-primary">clean up</span>.
    </h1>
  )
}
