# Web (web/)

- Next.js App Router with `cacheComponents` on. This Next version differs from older docs: read `web/node_modules/next/dist/docs/` before using an unfamiliar API.
- Route handlers that touch the CLI or the filesystem call `await connection()` first so they never prerender.
- Server-only modules end in `.server.ts` and import `server-only`. Only they may spawn the CLI.
- UI uses shadcn/ui components from `src/components/ui` (Base UI underneath: no `asChild`; style links with `buttonVariants`). Add new ones with `pnpm dlx shadcn@latest add <name>`.
- Colours come from the CSS variables in `globals.css`. Dark theme only, mint primary accent.
- Animations use GSAP via `useGSAP`, wrapped in `gsap.matchMedia("(prefers-reduced-motion: no-preference)")`. Mark page-entrance elements with `data-reveal` inside `<Reveal>`.
- pnpm only. Run `pnpm -C web lint`, `pnpm -C web exec tsc --noEmit` and `pnpm -C web build` before committing web changes.
