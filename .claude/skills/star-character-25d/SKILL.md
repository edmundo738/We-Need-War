---
name: star-character-25d
description: Pipeline reutilizável para criar, separar, validar, reconstruir, riggar, animar e integrar personagens anime 2.5D no projecto GUERRA!, inspirado no Code Frames.
---

# STAR CHARACTER 2.5D — REUSABLE PRODUCTION SKILL

## Purpose

Convert an approved character reference into a consistent 2.5D character asset package: canonical master artwork, aligned transparent parts, masks, meshes, rig, expressions, animation commands, previews, tests, and integration documentation.

Reference implementation:
https://github.com/code-frames/codeframes-anime-25d-character

Study the repository before using or adapting it. Do not assume every feature is compatible with the host project.

## Activation

Use this skill when asked to:
- create or revise a character;
- prepare a character master image;
- split artwork into layers;
- validate transparent parts;
- build or revise a 2.5D rig;
- create expressions or animations;
- integrate a character into GUERRA!.

## Non-negotiable rules

1. The approved master is the visual source of truth.
2. Do not silently invent hidden anatomy or costume details.
3. Every split part must have genuine alpha transparency.
4. Preserve the master canvas, scale, alignment, and coordinates. If cropped exports are used, store exact offsets and transforms.
5. Fully paint rear hair beneath the face to prevent holes during head turns.
6. Validate reconstruction before rigging.
7. A layered image is not automatically a working rig.
8. Do not claim support for motion that the art or rig cannot represent.
9. Preserve existing project architecture unless a documented, approved reason requires a change.
10. Distinguish IMPLEMENTED, TESTED, VISUALLY_VALIDATED, PENDING, and BLOCKED.
11. Do not claim success without artifacts and evidence.
12. Keep assets and character identity separate between characters; reuse tools, not another character's artwork.

## Pipeline

### 1. Audit
Inspect the host project's renderer, asset loader, animation system, resource lifecycle, tests, and performance constraints. Inspect the Code Frames source, prompts, rig tools, WebGL2 engine, and render pipeline. Write an architecture compatibility report before modifying the project.

### 2. Design
Create one canonical front-facing, full-body, neutral A-pose master with arms separated from the torso, visible hands and feet, simple background, and uniform lighting. Do not put turnarounds, expression grids, labels, or promotional art into the master image.

Record the character's visual invariants in `design-spec.json`.

### 3. Split
Extract independently controllable parts from the approved master. Use enough parts for correct articulation; 38 is a reference from the Code Frames example, not a hard limit.

Minimum groups:
- rear hair, side locks, fringe, front locks;
- face, ears, brows, mouth;
- eye whites, irises, pupils, highlights, eyelids, masks;
- torso, arms, forearms, hands, fingers as needed;
- costume panels, sleeves, trousers, footwear;
- accessories and detachable details.

Do not independently redraw parts in a way that changes the character. Keep a common canvas or preserve exact transforms for cropped pieces.

### 4. Validate
Generate a contact sheet and a reconstruction preview. Check alpha, dimensions, offsets, alignment, clipping, holes, duplicates, overlaps, depth order, and visual correspondence to the master. Reject serious defects before rigging.

### 5. Rig
Build deformable meshes, pivots, joints, masks, depth, occlusion, constraints, and secondary physics. Keep the rig data explicit and versioned. Respect the actual limits of the artwork. Add new views or artwork before promising unsupported rotations.

### 6. Direct
Provide a documented set of supported expression and motion commands. Natural-language instructions must map to known controls or a defined parser; never pretend arbitrary language is automatically supported.

### 7. Scene and integration
Integrate with the host project's renderer and existing scenes. Do not replace the renderer or add heavy dependencies without a compatibility analysis. Manage GPU resources and disposal correctly.

### 8. Test
Test reconstruction, alpha, alignment, eye masks, head turns, hair movement, costume deformation, transitions, resource disposal, integration, and measured performance. Attach screenshots and test output.

## Standard directory layout

```text
characters/{character_id}/
  master.png
  design-spec.json
  raw/
  parts/
  masks/
  meshes/
  rig/
  expressions/
  animations/
  previews/
  validation/
  manifest.json
```

## Required outputs

- canonical master;
- design specification;
- part manifest and transparent PNGs;
- masks and meshes;
- rig data;
- expression library;
- animation library;
- contact sheet and reconstruction;
- validation reports;
- integration documentation;
- evidence screenshots and test results.

## Status vocabulary

- NOT_STARTED
- IN_PROGRESS
- IMPLEMENTED
- TESTED
- VISUALLY_VALIDATED
- BLOCKED

IMPLEMENTED does not mean TESTED. TESTED does not automatically mean VISUALLY_VALIDATED.

## Character-specific note: Star (Frank)

Preserve the supplied reference identity: long wavy blonde hair, blue eyes, black/red star cap, circular earrings, star choker, white star top, oversized open black/red jacket, fingerless gloves, black cargo trousers with red details and chains, and white/red/black sneakers.

The reference image is a starting point, not proof of a production-ready master. Correct pose or anatomy defects while preserving identity, and document changes.

## Limitations

The original Code Frames example describes roughly ±30-degree head turns because it lacks rear-head artwork, and it does not provide real walking. Treat these as example limitations, not universal guarantees. Validate the actual adapted rig. Never claim walking, full 3D rotation, or arbitrary animation without implementing and testing the required assets and controls.
