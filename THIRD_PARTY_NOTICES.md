# Third-party notices

Terminal Appearance includes material adapted from SilentHacks/paseo-plus,
commit fa27c2d53e13bd599730e398f94697095f4983ef, by Silent Hacks, licensed under
Apache License 2.0. Original attribution remains in client/ghostty-import.ts and
client/preview.tsx. Amble modifications include bounded and reviewed imports,
strict named color and font validation, device-local sparse persistence,
searchable font selectors, cross-platform rendering and optional packaging.

The Apache License 2.0 is included in LICENSE. Host-provided React, React Native
and the foundation SDK retain their own licenses and are not bundled here.

Reviewed 2026-11-23 against paseo-plus 1e51dba480d42bcdecd07b489e2048491cf79206: the upstream
`ghostty-config.ts` and `terminal-appearance-preview.tsx` (the sources of these two files) are unchanged. Only
`ghostty-import-card.tsx` changed; its new desktop auto-locate of the Ghostty config reads the filesystem and is
not adopted, because this extension deliberately has no filesystem access. The attributed commit stays fa27c2d5.
