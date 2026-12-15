# Nix Configuration (macOS + WSL)

Multi-platform system configuration using nix-darwin (macOS) and NixOS-WSL (Windows).

## In Memory of Baran

![Baran](baran.jpg)

This repository is dedicated to the memory of **Baran**, who served as Chief Build Quality Assurance Officer until his passing. He is deeply missed.

For years, Baran supervised every commit from his position beside the desk, ensuring deterministic builds remained deterministic through his unwavering presence. His methodical approach to code review, characterized by intense staring, occasional sighs at poorly formatted Nix expressions, and a quiet insistence on reproducibility, set a standard we continue to honor.

He never understood Nix. None of us truly do. But he stayed anyway, through every failed build, every mysterious derivation error, every late night debugging session. He asked for nothing in return except presence, warmth, and the occasional walk that we probably didn't take often enough.

The dashboard header in this configuration displays his portrait. Not as decoration, but as a reminder that the best parts of our work were never really about the work at all.

Baran's legacy includes:
- Thousands of supervised `nix flake update` operations
- Countless hours of silent companionship during debugging
- A successor by the desk who will never know him, but carries on nonetheless

The position has been filled. The place never will be.

*Run free, good boy. Your builds will always succeed.*

## Structure

```
flake.nix                # Multi-machine flake

system/                  # System configs
  shared.nix             # macOS shared
  NO-GLV6Y9N492.nix      # Work Mac
  Helges-MacBook-Pro.nix # Personal Mac
  wsl-work.nix           # WSL NixOS

home/                    # home-manager configs
  shared.nix             # Cross-platform shared
  NO-GLV6Y9N492.nix
  Helges-MacBook-Pro.nix
  wsl-work.nix           # WSL home config

dock/                    # macOS Dock configurations
  NO-GLV6Y9N492.nix
  Helges-MacBook-Pro.nix

scripts/                 # All scripts
  install.sh             # macOS: install Nix + nix-darwin
  switch.sh              # macOS: rebuild
  update.sh              # Find upgrades + prep (flake lock, brew update)
  uninstall-nix.sh       # macOS: complete Nix removal
  clean-homebrew.sh      # macOS: pre-nix Homebrew cleanup
  discover-installed.sh  # Discover installed apps
  install-wsl-nixos.ps1  # Windows: WSL NixOS installer
  setup-nixos.sh         # WSL: post-install setup
```

## macOS

### Fresh Install

```bash
./scripts/install.sh
```

### Rebuild / Apply (nix + Homebrew + App Store)

```bash
sudo ./scripts/switch.sh
```

This builds and activates the flake. It also applies all software upgrades: nix
packages, Homebrew formulae and casks, and Mac App Store apps
(`homebrew.onActivation.upgrade = true`). Run `update.sh` first to fetch the
latest versions.

### Update (find upgrades + prep)

```bash
./scripts/update.sh
```

This does NOT upgrade software. It updates the flake lock (nix) and refreshes
Homebrew tap metadata with `brew update`. Then it previews what is outdated
(`brew outdated --greedy` and `mas outdated`). Apply everything with the switch:

```bash
sudo ./scripts/switch.sh
```

The split is deliberate. `update.sh` finds and pins the new versions.
`switch.sh` applies them. Homebrew and App Store versions are not pinned by the
flake — the switch upgrades them during nix-darwin activation, using whatever
`update.sh` last fetched.

### Uninstall

```bash
./scripts/uninstall-nix.sh
```

## Windows (WSL)

### Fresh Install

Right-click `scripts\install-wsl-nixos.cmd` → **Run as administrator**

Or from an elevated Command Prompt / PowerShell:

```cmd
.\scripts\install-wsl-nixos.cmd
```

For a different machine config, pass `-ConfigName` (default `wsl-work`):

```powershell
.\scripts\install-wsl-nixos.ps1 -ConfigName IMDI-computer
```

This will:
1. Enable/update WSL2
2. Download and import NixOS-WSL
3. Clone this repo inside WSL
4. Run initial setup

### After Install (inside WSL)

```bash
cd ~/git/github/setup/nix
sudo nixos-rebuild switch --flake .#wsl-work
```

### Rebuild

```bash
sudo nixos-rebuild switch --flake ~/git/github/setup/nix#wsl-work
```

## Machines

| Name | Type | Config |
|------|------|--------|
| NO-GLV6Y9N492 | Work Mac | `darwinConfigurations."NO-GLV6Y9N492"` |
| Helges-MacBook-Pro | Personal Mac | `darwinConfigurations."Helges-MacBook-Pro"` |
| wsl-work | Windows WSL | `nixosConfigurations."wsl-work"` |
| IMDI-computer | Windows WSL | `nixosConfigurations."IMDI-computer"` |

## Notes

### Brave Browser
Installed via Homebrew (not Nix) to preserve Apple code signature for iCloud Passwords. Extensions managed via enterprise policies.

Shields custom filters are written to Brave's `Local State` on switch. macOS 27 locks
`~/Library/Application Support/BraveSoftware/Brave-Browser` to Brave itself and never
prompts. One-time setup: in System Settings > Privacy & Security > Files & Folders, enable
the **Brave Browser** toggle for the terminal that runs `switch.sh` (Ghostty). Quit Brave
before the switch. The switch also clears Brave's compiled filter cache
(`Default/adblock_cache`), because Brave does not rebuild it when `Local State` changes.

External extensions (Vimium, iCloud Passwords) are installed from
`/Library/Application Support/Google/Chrome/External Extensions`. Brave reads this
Google path, not a BraveSoftware path. Approve each one once in `brave://extensions`.
