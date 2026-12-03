# Terminal Appearance

Optional terminal fonts, colors and reviewed Ghostty appearance import for Amble (formerly Amble).
The terminal workspace and its processes remain built into Amble.

Requires Amble **0.1.8-test or later (below 0.3.0; 0.2.x needs validation on a 0.2.0 host)** with the `terminal-appearance-v1` bridge on
both the computer and viewing client, and foundation SDK 0.11.2–0.11.x.
Earlier 0.1.8-test builds without that bridge are incompatible. Desktop and web
clients can run the extension; native store clients do not execute downloaded
extensions. No Ghostty installation, provider or cloud account is required.

## Install

1. Download the extension ZIP and extract its `terminal-appearance` folder.
2. Open **Settings > your computer > Plugins**. If plugins are off, explicitly
   enable them after reviewing Amble's trust notice.
3. Add the extracted folder through the existing local-folder installer, or run
   `amble-foundation plugin install /absolute/path/to/terminal-appearance` against
   the intended computer.
4. Open the extension's **Terminal Appearance** settings action. The same page is
   available from Command Center by searching for Terminal Appearance.

Plugins are trusted, unsandboxed code. This package has only a client entry: it
does not start a server process, terminal, listener or filesystem search, and
makes no network requests. Its settings apply to the device displaying the page,
including when the extension is installed on a remote computer.

Existing device-local terminal overrides remain in place. Disabling or removing
the extension preserves them and terminal sessions; **Reset terminal appearance**
clears only those overrides. Default terminal rendering continues to follow the
theme and code font when no overrides are saved.

Font selectors retain custom font stacks, fractional sizes from 9–22, and Follow
code font/size. Color controls retain all 16 ANSI colors, foreground/background,
cursor and selection colors. Edits remain drafts until Save. Ghostty import uses
explicit paste or file selection, a 64 KiB bound, Review, then Apply; unsupported
settings are reported without showing their values. Save errors retain drafts.

## Develop and package

Use the repository's prepared dependencies. Run `npm run typecheck` in this
directory and the terminal-appearance unit/browser suites in `packages/app`.
From the repository root, `python scripts/package-terminal-appearance-extension.py`
creates the downloadable ZIP and SHA-256 receipt. Installation does not need npm
or a package build. The package is compiled by the chosen Amble host.

The source package and download receipt are prepared locally. Publishing a public
download/listing and acceptance in an installed Amble build remain separate steps.
