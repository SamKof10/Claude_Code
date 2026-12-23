# MUDROOM

A premium e-commerce concept site for **MUDROOM ONE** — a massive automatic
bike wash box. Ride in, press one button, ride out clean.

> **This is a design study.** The machine does not exist. Every price,
> dimension, throughput figure, review and counter on the site is
> demonstration data, and the checkout completes without taking a payment.
> The site says so wherever a number appears.

## The brand

| | |
|---|---|
| Name | MUDROOM |
| Product | MUDROOM ONE — CORE / PRO / PARK |
| Tagline | Dirt stops here. |
| Palette | Steel `#0d0f11` ground · concrete `#e9eae5` light sections · hi-vis `#c8f249` as the single accent · water blue for readouts · mud ochre only on dirty things |
| Type | Archivo (display + body), JetBrains Mono (labels, numbers) |
| Mark | The box seen head-on: cabinet outline, shutter slats, hi-vis sill |

The one rule the palette follows: **mud is semantic**. Ochre appears on
dirty bikes and nowhere else, so the moment it disappears means something.

## What is in it

- **Hero** — a 760 vh pinned film. Page scroll *is* the wash cycle and the
  camera goes through it: past the closing shutter, through the glass, along
  the drivetrain while the brush goes by, back out beside the clean bike.
- **One box. Every bike.** — eight 3D bikes on a turntable (drag or scroll to
  turn), with per-bike specs and the honest limits of the bay envelope.
- **How it works** — four steps in one pinned shot.
- **Cleaning technology** — the machine comes apart around the bike, one
  system per stop, then the selectable wash programs.
- **From this… to this.** — a pinned stage where the brush really wipes the
  mud off the frame as you scroll.
- **Built for the mess.** — five drawn vignettes of what actually comes home
  on a bike. No stock photography anywhere on the site.
- **Technical specs**, **social proof**, **FAQ**.
- **Buy** — a live configurator (configuration, finish, options,
  installation, warranty) that prices as you go, adds to a cart drawer with
  a fly-to-cart animation, and runs a five-step checkout ending in
  *Welcome to the clean side.*
- **Rent** — an event rental calculator (type × duration × volume) and a
  separate four-step quote flow ending in *Request received.*

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict ·
Tailwind CSS 4 · Motion · three · lucide-react. No other runtime dependencies.

The bikes and the machine are procedural three.js geometry: no model files,
no textures to download. The older SVG art (`BikeArt`, `WashScene`) stays as
thumbnails and as the fallback when WebGL is not available.

## Structure

```
src/
  app/            routes: /, /checkout, /rental, 404
  components/
    layout/       navbar, footer, logo, skip link
    sections/     one file per page section
    three/        Stage (canvas + fallback), MachineView, useScrub
    product/      BikeArt, WashBox, WashScene, MessArt, BoxThumb
    cart/         drawer, fly-to-cart
    checkout/     five-step checkout
    rental/       four-step quote flow
    ui/           button, fields, reveal, accordion, marquee, toast, …
  three/          engine, bikes, machine, water, materials (loaded lazily)
  lib/
    products.ts   catalogue, SKU encoding, pricing
    cart.tsx      cart context + reducer + localStorage
    payments.ts   PaymentProvider seam (demo today, Stripe tomorrow)
    rental.ts     rental pricing model + request seam
    bikes.ts      bike geometry and specs
    content.ts    marketing copy and demo data
standalone/       single-file build (esbuild + hash router + Tailwind CLI)
```

## Commands

```bash
npm run dev          # dev server
npm run build        # production build
npm run lint
npm run export       # STATIC_EXPORT=1 → ./out, a plain folder of HTML
npm run standalone   # → standalone/dist/local.html, the whole site in one file
```

## Payments

The checkout talks only to the `PaymentProvider` interface in
`src/lib/payments.ts`. Swapping the demo provider for Stripe means
implementing that interface against `/api/checkout/session` and changing one
line in `getPaymentProvider()` — no component knows the difference. The
commented sketch in that file sends SKUs and quantities only, so the server
re-prices from the catalogue and the client can never dictate an amount.

## Notes on the animation work

- One WebGL context for the whole page. Each `Stage` is a plain 2D canvas
  that hands the engine a scene state per frame; only stages on screen are
  drawn. Resolution drops by itself when frames get slow.
- Scroll progress lives in a ref, never in React state. `useScrub` damps it
  and writes `--in` / `--out` on elements with `data-from` / `data-to`, so
  type and picture move on the same clock.
- Camera moves are keyframe lists (`FILM`, `VIEWS`) run through a
  Catmull-Rom spline. To recut a section, edit the list.
- Mud is a shader layer on every bike material with a world-space wipe
  plane, so it comes off exactly where the brush is.
- Lettering on frame, tyres and shell is canvas text and is painted again
  once the webfonts have arrived.
- Nothing branches its markup on `useReducedMotion()`. That hook is false
  during SSR, so a branch tears hydration. Reduced motion is handled once by
  `<MotionConfig reducedMotion="user">` and by the CSS block in
  `globals.css` — which is also why the brush bristles animate in CSS rather
  than SMIL: the reduced-motion block can stop CSS and cannot stop SMIL.
- Trig-derived SVG coordinates are rounded to three decimals. `Math.cos` is
  not bit-identical between Node and V8-in-the-browser, and a last-digit
  difference in a spoke coordinate is a hydration mismatch.
