---
id: R00009
title: Solid, Vite and TypeScript project
kind: task
status: done
parent: R00008
labels: [infra]
started: 2026-12-22
finished: 2026-12-22
---

# R00009: Solid, Vite and TypeScript project

Create the SolidJS project with Vite and strict TypeScript, with a skin manifest and a build that produces
the zip Decaid installs.

## Scope

- Solid, Vite, TypeScript in strict mode.
- `skin-manifest.json` and a `zip` script that packages `dist/`.
- An `npm run dev` that can point at any Decaid (real or mock) through a dev proxy.

## Done when

`npm run dev` serves an empty Ritual page, and `npm run build` produces an installable zip.
