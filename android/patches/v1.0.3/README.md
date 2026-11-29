# Android Patch Overview — Release 1.0.3 (versionCode 48)

This directory contains selected client-side scripts, runtime libraries, and the verified offline skill-pack manifest shipped inside **`Pol-Cloudflare-Bridge-1.0.3.apk`** (`app.pol.bridge`, `versionCode: 48`, `versionName: "1.0.3"`).

## Files in this folder

| File | Role |
| :--- | :--- |
| `pol_studio_ui.js` | Liquid Obsidian glassmorphism UI overlay injected into the Antigravity WebView: Vibe Studio 6-tile quick-create Bento Grid, My Creations gallery, 1,404-skill browser with category filters (including `🧬 علمی و آزمایشگاهی`), Live Interactive Artifact inline cards & fullscreen stage, Live Browser Agent modal, Dual Split-Tunnel controls, and bilingual Persian/English toggle. |
| `pol-bridge.js` | Offline runtime bridge (`window.PolBridge`) loaded by interactive artifacts for viewport fitting, Persian/RTL typography helpers, state storage, haptic feedback, PNG/SVG/HTML export, and Live Stage messaging. |
| `pol-papermorph.css` & `pol-papermorph.js` | Offline Persian Paper-Morph & RoughJS tactile animation toolkit for whiteboard explainers, paper cutouts, and hand-drawn diagrams. |
| `skills-manifest.json` | Verified inventory of all **1,404 offline skills** and **8,680 reference files** across **48 packs** (sourced from **49 open-source GitHub repositories**) bundled inside `assets/pol-studio/skills-bundle.zip`. |

## Native Android (`app.pol.studio.*` / `classes3.dex` & `classes6.dex`) highlights

- **`LiveStageServer`**: Local HTTP stage server serving interactive HTML/SVG/WebGL artifacts plus 11 offline libraries (`three.bundle.js`, `rough.min.js`, `matter.min.js`, `echarts.min.js`, `mermaid.min.js`, `katex.min.js`, `katex.min.css`, `tone.min.js`, `pol-bridge.js`, `pol-papermorph.js`, `pol-papermorph.css`) with zero external CDN requirement.
- **`PolSkillHub`**: On-device skill catalog & zip-backed lazy reader (`skills-bundle.zip`, `10,084` CRC-verified entries) supporting full `SKILL.md` + `refs` extraction into the workspace.
- **`PolAgentRpcServer` & `PolAgentV10Tools`**: Local MCP RPC tools (`artifact_publish`, `artifact_verify`, `skill_search`, `skill_load`, `skill_load_bundle`, `browser_open`, `browser_snapshot`, `browser_eval`, etc.) exposed automatically via `PolAgentMcpBootstrap` (`POL-AGENT-V12`).
- **`PolArtifactVerifier`**: Headless Android WebView runtime verifier that loads generated artifacts, captures console/JS errors, verifies rendered dimensions and visual non-blank canvas/SVG content, and reports structured diagnostics back to the agent before publication.
- **`PolCreationsManager`**: Persistent local library (`آثار من`) with instant re-open, duplicate, delete, and HTML export.
- **`PolGoogleRetry`**: Bounded zero-dropout automatic retry layer with exponential backoff for transient upstream Google / Cloudflare disconnects.
- **Dual Split-Tunnel**: Optional independent routing for Antigravity, Custom APIs, and the in-app browser (Direct vs Cloudflare Worker Bridge).

## Pre-release 1.0.3 Bug Fixes Audited & Applied

1. **Missing `science` filter pill in Skills UI**: Added `{ id: 'science', label: '🧬 علمی و آزمایشگاهی' }` to `SKILL_CATEGORIES` in `pol_studio_ui.js` so all 177 scientific skills are directly filterable.
2. **Drag-resizer event-listener leak**: Bound named `touchmove` / `touchend` / `mousemove` / `mouseup` listeners in `createLiveArtifactCard` and cleanly detached them via `cleanupDragListeners()` when an artifact card is dismissed.
3. **Relative artifact URL race on cold start**: Guarded `hydrateArtifactLinks()` so relative `/stage/artifacts/...` links wait until `STATE.stageUrl` is initialized instead of resolving to broken relative paths.
4. **Version & language toggle alignment**: Synced `LiveStageServer` `/health`, `PolAgentRpcServer`, `PolAgentMcpBootstrap` (`POL-AGENT-V12`), `catalog.json`, and the UI header badge to `1.0.3` (`versionCode 48`), and synced `#ps-lang-toggle` text with the active language state.
