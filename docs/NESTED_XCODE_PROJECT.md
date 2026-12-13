# The nested `KappaKonnect/` folder — investigation

**Date:** 2026-12-13. **Status:** investigated, not touched. Owner decision required.

## What the real mobile app is

`capacitor.config.ts` wires this web app's own build output (`webDir: "dist"`)
into Capacitor's generated native wrappers at the repo root:

- `ios/App/` — the real iOS project (App.xcodeproj, CocoaPods, `debug.xcconfig`)
- `android/` — the real Android project (Gradle)

These are what `npx cap sync` / `npx cap open ios` target. **This is the
mobile app.**

## What `KappaKonnect/` is

A **separate, unrelated Xcode project** sitting in the repo root, untracked
by this repo's git (it is not in `.gitignore` either — it's simply never been
`git add`ed). It is not a Capacitor artifact:

- It has **its own independent `.git` directory** with its own commit
  history (`KappaKonnect/.git/`) — a nested repo, not a submodule.
- It has `KappaKonnect/KappaKonnect/KappaKonnect.xcdatamodeld` — a **Core
  Data model file**. Capacitor-generated iOS projects never have one; this
  is a hallmark of a hand-built native Swift/SwiftUI app.
- It has its own `KappaKonnectTests` and `KappaKonnectUITests` targets,
  separate from anything this repo's CI or test suite knows about.

## Conclusion

This folder is **not needed for the mobile application** — `ios/App` already
serves that role and is the one actually referenced by `capacitor.config.ts`.
`KappaKonnect/` appears to be an earlier native-iOS prototype (or an
unrelated project that happens to share the name) that was copied into this
repo's working directory by accident, with its own git history intact.

## What I did NOT do

I did not delete, move, or modify this folder, and did not add it to git.
Per instructions, that decision is the owner's:

- **If it's dead/accidental:** safe to delete outright (it isn't tracked by
  this repo's git, so removing it doesn't touch this repo's history; back up
  its own `.git` history first if any of its code matters).
- **If it's a real, separate native-iOS effort you want to keep:** move it
  out of this repository entirely (it has its own git history and shouldn't
  live nested inside an unrelated project's working directory).
- **If you're unsure:** `cd KappaKonnect && git log --oneline -20` to see
  what's actually in it before deciding.
