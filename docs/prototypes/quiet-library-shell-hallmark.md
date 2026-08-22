/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V4 */

# Quiet Library Shell Hallmark Prototype

Issue: [Prototype the first-phase Quiet Library shell UI with Hallmark](https://github.com/Got17/home-drive-planning/issues/30)

## Revision Note

This revision supersedes the earlier cobalt `frame` / `rail` / `sheet` prototype. The rejected direction felt too generic and visually cold, so this pass uses the grilling decisions as the design contract: Google Drive-familiar information architecture, warmer private-library surfaces, muted teal accent, no fake Library actions, first-class light/dark/system themes, and a Member-controlled grid/list Library view.

## Pre-flight Findings

- Font stack: none detected. `home-drive-web` is documentation-only and has no `package.json`, `next/font`, CSS, or token files yet.
- Palette: none detected. No existing token system is present in `home-drive-web`.
- Motion: none detected. No motion library is installed because the web scaffold does not exist yet.
- Spacing: none detected. No Tailwind or CSS spacing scale exists yet.
- Framework: planned Next.js App Router, but not yet scaffolded. The binding structure remains the decision in [Decide the initial web scaffold and Quiet Library shell boundary](https://github.com/Got17/home-drive-planning/issues/25).

Hallmark preserves the issue 25 boundary: App Router, `(auth)` and `(app)` route groups, `/me` auth-state loading, API-owned sign-in/sign-out, desktop/mobile shell responsibilities, and honest empty states.

## Prototype

Open [quiet-library-shell-prototype.html](quiet-library-shell-prototype.html) directly in a browser.

It supports:

- `?variant=drive`: Google Drive-like shell rhythm, tuned warmer and simpler.
- `?variant=library`: warmer personal-library direction with shelf-like ghost structure.
- `?variant=manager`: minimal file-manager direction with denser row ghosts.
- `?theme=system`: default, follows OS preference.
- `?theme=light`: warm light theme.
- `?theme=dark`: practical warm charcoal theme.
- `?view=grid`: compact Folders plus first-page File preview surfaces.
- `?view=list`: denser Google Drive-like row layout.
- `?state=shell`: authenticated empty Library shell.
- `?state=signin`: signed-out sign-in screen.
- `?state=loading`: auth-state loading.
- `?state=auth-error`: OAuth return/auth error screen.
- `?state=unexpected`: unexpected auth/API failure.

## Hallmark Direction

- Genre: product workbench, adapted to an authenticated app surface.
- Macrostructure: Workbench. The shell is judged by the product surface itself, not by a hero or marketing sequence.
- Theme: custom Drive-familiar warm private library.
- Accent: muted teal/blue-green, restrained to active state, focus, theme selection, and primary auth action.
- Navigation: app-native desktop sidebar plus mobile top bar and drawer.
- Footer: none inside the authenticated app shell. Public auth screens use only a quiet single-line footer.
- Enrichment: compact Folder ghosts, row ghosts, and File preview surfaces. File previews stand in for the first page of real file content; the prototype does not invent file names or document contents.
- Motion: button press feedback, menu/drawer entrance, and skeleton shimmer only; reduced-motion collapses movement.

## Recommended Direction

Use `drive` as the implementation baseline, with selective warmth from `library`.

Why:

- It borrows the layout muscle memory people already have from Google Drive without cloning future functionality.
- It keeps the first-phase left nav honest: Personal Library and Shared Library only.
- It reserves top-bar rhythm for title, breadcrumb/location, and Member menu, without showing fake search.
- The Library surface supports grid and list views. Grid keeps Folders compact and gives Files the larger first-page preview treatment; list uses denser rows.
- Mobile collapses to a top app bar and drawer, not a bottom nav or fake create action.

## Visual Language

- Paper: warm off-white in light mode, warm charcoal in dark mode; no pure white or pure black base.
- Ink: tinted charcoal/light ink pairs chosen for contrast.
- Accent: muted teal with low area coverage.
- Type: Bricolage Grotesque for product display, Geist for UI/body, Geist Mono only for the compact Home Drive mark and state labels.
- Radius: 8px or less for app surfaces.
- Borders: hairlines carry structure. Shadows only appear on floating menus or auth cards.

## Screen Decisions

### Sign-in

The screen is quiet and direct: Home Drive identity, one sentence about private household storage, and one primary action, `Sign in with Google`. The button navigates to the API OAuth start route; Next.js does not own the OAuth exchange.

### Signed Out

A normal `/me` `401 unauthenticated` is not an error. It should render or redirect to sign-in without a toast.

### Auth Error

OAuth/auth-return errors get a dedicated recoverable screen with a plain explanation and retry sign-in action. Include request ID only when the API provides one.

### Loading

The authenticated shell shows a stable frame and skeleton regions while `/me` resolves. Avoid a centered spinner-only page because it hides the app shape and causes a perceptual jump.

### Authenticated Shell

Desktop uses a left sidebar plus a top content bar. Mobile uses a compact top bar and drawer. The first route should be `/library`, with the empty state shown inside the shell.

### Empty Library

Use this copy direction:

```text
Library is ready
Your Home Drive shell is connected. Files and folders will appear here when Library storage is added.
```

No fake file names, sample folder labels, disabled upload buttons, search boxes, storage gauges, or Recycle Bin affordances.

### Grid/List View

Members can switch between grid and list display, similar to Google Drive. This is a view preference for the shell, not a route change.

- Grid: Folders should be compact and not consume the same area as Files.
- Grid: Files should use a first-page preview surface once real content exists.
- List: Files and Folders should collapse to dense rows for scanning.
- Prototype previews remain unlabeled and content-neutral until real Library data exists.

### Member Menu and Sign-out

The Member menu shows the Member name/email, theme choices (`System`, `Light`, `Dark`), and `Sign out`. Sign-out remains a structured mutation: fetch/use CSRF, call `POST /api/v1/auth/logout`, then redirect to `/sign-in`. Repeated/expired logout still lands cleanly on sign-in.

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
- No fake file names, Uploads, Recycle Bin, search, or storage widgets.
- Grid/list switching is included; File preview surfaces model where real first-page previews will render later.
- No three-column marketing feature grid.
- No gradient text, purple-blue hero, orb decoration, or fake browser/device chrome.
- Interactive elements define hover, focus-visible, active, disabled, loading, error, and success styling hooks.
- Prototype CSS uses named tokens; OKLCH values live in `quiet-library-shell-tokens.css`.
- Root uses `overflow-x: clip`, and the prototype is verified at 320px, 375px, 414px, 768px, and desktop widths across light/dark/system/view cases.
