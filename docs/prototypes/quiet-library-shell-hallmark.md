/* Hallmark · pre-emit critique: P5 H4 E4 S5 R5 V4 */

# Quiet Library Shell Hallmark Prototype

Issue: [Prototype the first-phase Quiet Library shell UI with Hallmark](https://github.com/Got17/home-drive-planning/issues/30)

## Pre-flight Findings

- Font stack: none detected. `home-drive-web` is documentation-only and has no `package.json`, `next/font`, CSS, or token files yet.
- Palette: none detected. No existing token system is present in `home-drive-web`.
- Motion: none detected. No motion library is installed because the web scaffold does not exist yet.
- Spacing: none detected. No Tailwind or CSS spacing scale exists yet.
- Framework: planned Next.js App Router, but not yet scaffolded. The binding structure is the decision in [Decide the initial web scaffold and Quiet Library shell boundary](https://github.com/Got17/home-drive-planning/issues/25).

Hallmark will preserve the planning decision from issue 25: App Router, `(auth)` and `(app)` route groups, `/me` auth-state loading, structured API sign-in/sign-out boundaries, quiet desktop/mobile shell responsibilities, and honest empty states.

## Prototype

Open [quiet-library-shell-prototype.html](quiet-library-shell-prototype.html) directly in a browser.

It supports:

- `?variant=frame`: recommended direction.
- `?variant=rail`: denser desktop-first alternative.
- `?variant=sheet`: mobile-first alternative.
- `?state=shell`: authenticated empty Library shell.
- `?state=signin`: signed-out sign-in screen.
- `?state=loading`: auth-state loading.
- `?state=auth-error`: OAuth return/auth error screen.
- `?state=unexpected`: unexpected auth/API failure.

## Hallmark Direction

- Genre: modern-minimal, adapted from product marketing into an authenticated app surface.
- Macrostructure: Workbench. The shell is judged by the product surface itself, not by a hero or marketing sequence.
- Theme: Cobalt-leaning cool light system, softened for a private household file Library.
- Navigation: app-native desktop sidebar plus mobile drawer, not a landing-page nav.
- Footer: none inside the authenticated app shell. Public auth screens use a single-line support/legal footer only.
- Enrichment: none. Real Library content is out of scope, and fake file rows would mislead the implementation.
- Motion: motion-cut except drawer/menu transitions, button press feedback, and skeleton shimmer for loading.

## Recommended Variant

Use `frame` as the implementation direction.

Why:

- It gives the product a calm, owned frame without cloning full Google Drive chrome.
- The left sidebar holds only first-phase destinations: Personal Library and Shared Library.
- The top bar stays quiet: current Library title, Member menu, and sign-out access.
- The empty Library area is honest. It communicates readiness without sample Files, Folders, Uploads, previews, Recycle Bin, search, or storage widgets.
- Mobile collapses to a top bar plus drawer without inventing a bottom add/upload action.

## Visual Language

- Paper: cool off-white, not pure white.
- Ink: cool charcoal, not pure black.
- Accent: one restrained cobalt signal for active Library, focus rings, and primary auth action.
- Type: Space Grotesk for display/wordmark, Inter for body/UI, JetBrains Mono for short state labels.
- Radius: 8px or less for app surfaces; avoid pill-heavy app chrome except compact utility controls.
- Borders: hairlines carry structure. Shadows are minimal and only used where a surface must float.

## Screen Decisions

### Sign-in

The screen should be quiet and direct: Home Drive identity, one sentence about private household storage, and one primary action, `Sign in with Google`. The button navigates to the API OAuth start route; Next.js does not own the OAuth exchange.

### Signed Out

A normal `/me` `401 unauthenticated` is not an error. It should render or redirect to sign-in without a toast.

### Auth Error

OAuth/auth-return errors get a dedicated recoverable screen with a plain explanation, a retry sign-in action, and no humor. Include request ID only when the API provides one.

### Loading

The authenticated shell should show a stable frame and skeleton regions while `/me` resolves. Avoid a centered spinner-only page because it hides the app shape and causes a perceptual jump.

### Authenticated Shell

Desktop uses a left sidebar plus a top content bar. Mobile uses a compact top bar and drawer. The first route should be `/library`, with the empty state shown inside the shell.

### Empty Library

Use this copy direction:

```text
Library is ready
Your Home Drive shell is connected. Files and folders will appear here when Library storage is added.
```

No fake file names, sample folder rows, disabled upload buttons, search boxes, grid/list toggles, storage gauges, or Recycle Bin affordances.

### Member Menu and Sign-out

The Member menu should show the Member name/email, a small signed-in status line, and `Sign out`. Sign-out is a structured mutation: fetch/use CSRF, call `POST /api/v1/auth/logout`, then redirect to `/sign-in`. Repeated/expired logout still lands cleanly on sign-in.

## Next.js Structure Pointer

When implementation begins, place the shell under the route structure decided in issue 25:

```text
src/app/(auth)/sign-in/page.tsx
src/app/(auth)/auth-error/page.tsx
src/app/(app)/layout.tsx
src/app/(app)/library/page.tsx
src/app/(app)/library/loading.tsx
src/app/(app)/library/error.tsx
src/app/(app)/library/_components/quiet-library-shell.tsx
src/app/(app)/library/_components/empty-library-placeholder.tsx
src/app/(app)/library/_data/get-current-member.ts
src/features/auth/
src/features/library-shell/
src/lib/api/
src/lib/env/
src/server/auth.ts
```

## Slop Test Summary

- No invented metrics or fake proof.
- No fake Files, Folders, Uploads, previews, Recycle Bin, search, or storage widgets.
- No three-column marketing feature grid.
- No gradient text, purple-blue hero, orb decoration, or fake browser/device chrome.
- Interactive elements define hover, focus-visible, active, disabled, loading, error, and success styling hooks.
- Prototype CSS uses named tokens and OKLCH values at the token layer.
- Root uses `overflow-x: clip`, and the prototype is designed for 320px, 375px, 414px, 768px, and desktop widths.

