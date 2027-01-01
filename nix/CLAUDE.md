# Nix Configuration

Nix-specific rules layered on top of the root CLAUDE.md.

## lsp-servers.nix

Single source of truth for LSP server configs — shared by nvf and Claude Code. Changes here affect both.

## Change Strategy

- **Verify side effects** - App configs (VS Code extensions, Brave extensions, etc.) can be wiped by Nix if managed declaratively. Always check what Nix will manage vs what the user manages manually
- **Update todo** - Only mark done after user confirms working
- **Stage/commit before rebuild** - This is a flake; `nix`/`darwin-rebuild`/`home-manager` only see files tracked by git. **New (untracked) files are invisible to the build** — a fresh script under `bin/` won't be picked up until it's at least `git add`ed. Always `git add` (ideally commit) new/changed files *before* telling the user to run `sudo ./scripts/switch.sh`, or the switch will silently build the old tree.

## Special Cases

- **Brave Browser**: Installed via Homebrew (not Nix) for iCloud Passwords compatibility
- **Ghostty**: Installed via Homebrew (not Nix) - nixpkgs only supports Linux
- **MinimAltTab**: Own app, personal Mac only (`Helges-MacBook-Pro`). Installed via cask `helgeu/tap/minimalttab` from the tap `github.com/helgeu/homebrew-tap`. A manual copy in `/Applications` (for example a local Xcode build) blocks the cask install: move it to the Trash first.
- **Homebrew cleanup**: `homebrew.onActivation.cleanup = "uninstall"` removes every brew, cask and **App Store app** that the config does not list (`mas uninstall` moves the app to the Trash). List every App Store app to keep in `masApps`, including free Apple apps (Keynote, Numbers, Pages, iMovie, GarageBand). Before you add a new cleanup scope, run `brew bundle cleanup --file=<Brewfile>` without `--force` to see what it removes.
- **Azure CLI extensions**: Declare them in `azure-cli.withExtensions [ azure-cli-extensions.<name> ]` in `home-manager/shared.nix`. The nix `az` cannot install extensions at runtime: the extension dir is in the read-only store and its python has no pip. A missing extension fails with `Pip failed with status code 1`. Do not use `az extension add` or dynamic install.
- **macOS-only packages**: `xcodegen`, `iterm2`, `ghostty`
- **Config paths**: macOS uses `Library/Application Support/`, Linux uses `.config/`

## VS Code Extension Dependencies

When adding VS Code extensions, check for dependencies using:
```bash
jq '.extensionDependencies' ~/.vscode/extensions/<ext>/package.json
```

Known dependencies (must be added explicitly in Nix):
- `42crunch.vscode-openapi` → `redhat.vscode-yaml`
- `ms-dotnettools.csdevkit` → `ms-dotnettools.csharp`, `ms-dotnettools.vscode-dotnet-runtime`
- `ms-dotnettools.csharp` → `ms-dotnettools.vscode-dotnet-runtime`
