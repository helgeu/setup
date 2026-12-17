{
  config,
  pkgs,
  lib,
  ...
}:
let
  isDarwin = pkgs.stdenv.hostPlatform.isDarwin;
  isLinux = pkgs.stdenv.hostPlatform.isLinux;
  marketplace = pkgs.vscode-marketplace;
in
{
  programs = {
    vscode = {
      # Disable on Linux/WSL - use Windows VS Code with Remote-WSL extension
      enable = isDarwin;
      # Nix manages extensions as individual symlinks in a writable directory.
      # mutableExtensionsDir=true is required because VS Code (and built-in
      # Copilot Chat) writes temp/session files to the extensions dir at runtime.
      mutableExtensionsDir = true;
      # Keep settings.json writable by VS Code at runtime. Without this,
      # home-manager symlinks it read-only into the Nix store, so anything
      # VS Code tries to persist (Copilot sign-in state, theme, UI toggles)
      # fails with EACCES. Home-manager instead merges the declared settings
      # below into the real writable file during activation (declared values
      # win). Requires VS Code to be closed during `switch`.
      profiles.default.mutableUserSettings = true;
      profiles.default.userSettings = {
        "editor.fontFamily" =
          "'MesloLGM Nerd Font','MesloLGS Nerd Font','MesloLGL Nerd Font', Menlo, Monaco, 'Courier New', monospace";
        "terminal.integrated.fontFamily" = "MesloLGM Nerd Font";
        "editor.fontLigatures" = true;
        "update.mode" = "none"; # Nix manages VS Code updates
        "chat.agent.enabled" = true;
        # Ionide: disable all inline type/parameter/pipeline hints and lenses
        "FSharp.inlayHints.enabled" = false;
        "FSharp.inlayHints.typeAnnotations" = false;
        "FSharp.inlayHints.parameterNames" = false;
        "FSharp.pipelineHints.enabled" = false;
        "FSharp.lineLens.enabled" = "never";
        "FSharp.codeLenses.signature.enabled" = false;
        "FSharp.codeLenses.references.enabled" = false;
        "[fsharp]" = {
          "editor.inlayHints.enabled" = "off";
        };
        "chat.agent.maxRequests" = 250;
        "chat.tools.terminal.autoApprove" = {
          "/^dotnet test$/" = {
            "approve" = true;
            "matchCommandLine" = true;
          };
          "/^dotnet build$/" = {
            "approve" = true;
            "matchCommandLine" = true;
          };
        };
      }
      // lib.optionalAttrs isDarwin {
        "terminal.integrated.defaultProfile.osx" = "pwsh";
        "powershell.powerShellAdditionalExePaths" = {
          "Nix pwsh" = "/etc/profiles/per-user/${config.home.username}/bin/pwsh";
        };
      }
      // lib.optionalAttrs isLinux {
        "terminal.integrated.defaultProfile.linux" = "pwsh";
      };
      # Extensions from VS Code marketplace via nix-vscode-extensions (updated daily)
      # .NET extensions use nixpkgs versions (marketplace builds fail due to platform patches)
      profiles.default.extensions = [
        # GitHub Copilot Chat is auto-installed by VS Code at runtime — do NOT add here
        # OpenAPI
        marketplace."42crunch".vscode-openapi
        marketplace.redhat.vscode-yaml # Required by vscode-openapi
        # .NET (nixpkgs - marketplace versions fail to build)
        pkgs.vscode-extensions.ms-dotnettools.vscode-dotnet-runtime
        pkgs.vscode-extensions.ms-dotnettools.csharp
        pkgs.vscode-extensions.ms-dotnettools.csdevkit
        # Languages
        marketplace.ionide.ionide-fsharp
        marketplace.jnoortheen.nix-ide
        marketplace.ms-vscode.powershell
        # Tools
        marketplace.hediet.vscode-drawio
        marketplace.chrischinchilla.vscode-pandoc
        marketplace.bierner.markdown-mermaid
        # Code quality (nixpkgs - bundles platform-specific JRE/analyzers)
        pkgs.vscode-extensions.sonarsource.sonarlint-vscode
      ];
    };
  };

  # Durable guard against silent activation failures.
  #
  # Stale VS Code extension symlinks from an older generation, plus the
  # `extensions.backup` that `backupFileExtension` leaves behind, make
  # home-manager's `checkLinkTargets` abort. Because the per-user activation
  # runs as a postActivation sub-step (`launchctl asuser ... activation-<user>`),
  # that abort does NOT fail `darwin-rebuild switch` — the system switch reports
  # success while ~/.claude and every other home file silently go stale.
  #
  # Pre-clean before `checkLinkTargets` so activation always proceeds. Safe:
  # these are regenerated nix-store symlinks, not data. Real directories (e.g.
  # VS Code's runtime-installed Copilot Chat) are not symlinks, so they survive.
  home.activation = lib.mkIf isDarwin {
    cleanVscodeExtensionConflicts = lib.hm.dag.entryBefore [ "checkLinkTargets" ] ''
      ext="$HOME/.vscode/extensions"
      rm -rf "$ext.backup"
      [ -d "$ext" ] && find "$ext" -maxdepth 1 -type l -delete
    '';
  };
}
