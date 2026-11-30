{
  pkgs,
  lib,
  beads,
  ...
}:
let
  isDarwin = pkgs.stdenv.hostPlatform.isDarwin;
  combinedDotnet =
    with pkgs.dotnetCorePackages;
    combinePackages [
      sdk_8_0
      sdk_9_0
      sdk_10_0
      sdk_11_0_ga # GA 11.0.100 from nixpkgs master, see overlays/dotnet-sdk-11.nix
      runtime_8_0
    ];
in
{
  imports = [
    ../git.nix
    ../zsh.nix
    ../nvf.nix
    ../vscode.nix
    ../ai
    ../bin
    ../vale
  ];

  # Shared packages (cross-platform)
  home.packages =
    with pkgs;
    [
      # Azure / Cloud
      (azure-cli.withExtensions [
        azure-cli-extensions.azure-devops
        azure-cli-extensions.resource-graph
        azure-cli-extensions.application-insights
      ])

      # .NET development
      combinedDotnet
      # combinePackages links only host/packs/sdk/... into the merged root, so the SDK's
      # dnx launcher is lost. Aspire 17 AppHosts run dnx to fetch the CLI bundle (ASPIRE009).
      (writeShellScriptBin "dnx" ''exec ${combinedDotnet}/bin/dotnet dnx "$@"'')
      aspire-cli # Aspire 17 CLI and bundle, see overlays/aspire-cli.nix
      temurin-bin-21 # JDK 21 (LTS) for dotnet-sonarscanner; Java 17 is deprecated as a scanner runtime
      # Shell tools
      delta
      fd
      ripgrep

      # JS/Node
      fnm

      # Dev tools
      (python3.withPackages (ps: [ ps.xlsxwriter ])) # ado-prs-export/chart
      pandoc
      texliveSmall # Needed for pandoc PDF output (xcolor + recommended LaTeX pkgs)
      powershell
      nixfmt
      nixpkgs-review # Test nixpkgs PRs locally before review/approval
      gitleaks
      shellcheck
      trivy # Pre-push security scan in repos (bosetting-backend); native nixpkgs, not Homebrew
      beads.packages.${pkgs.stdenv.hostPlatform.system}.default # Yegge's beads (bd) - issue tracker for AI agents, latest from upstream flake

      # Git
      git-credential-manager

      # Utilities
      zip

      # Nvim tools
      tree-sitter # Parser generator (for treesitter CLI)
      imagemagick # Image manipulation (magick)
      mermaid-cli # Diagram generation (mmdc)
    ]
    ++ lib.optionals isDarwin [
      # macOS-only
      xcodegen # Swift project generation
      # alt-tab-macos: installed via Homebrew cask instead (system/shared.nix).
      # The nixpkgs build is ad-hoc signed, which fails macOS TCC's stored
      # Developer-ID code requirement for Screen Recording -> permission prompt
      # loops forever. The official signed cask satisfies TCC and persists grants.
    ];

  home.sessionVariables = {
    MANPAGER = "nvim +Man!";
    DOTNET_ROOT = "${combinedDotnet}/share/dotnet";
  };

  programs.home-manager.enable = true;

  programs.direnv = {
    enable = true;
    enableZshIntegration = true;
    nix-direnv.enable = true;
  };

  programs.fzf = {
    enable = true;
    enableZshIntegration = true;
  };

  programs.tmux = {
    enable = true;
    mouse = true; # click windows in the status bar, scroll, resize panes by drag
    baseIndex = 1; # windows start at 1 (matches prefix + 1)
    terminal = "tmux-256color";
    historyLimit = 50000;
    extraConfig = ''
      # Truecolor passthrough so Dracula looks right under Ghostty
      set -ag terminal-overrides ",xterm-256color:RGB,ghostty:RGB"

      # Keep the "tab" order tidy: renumber windows when one closes
      set -g renumber-windows on

      # Status bar reads like a tab strip (click a window to switch)
      set -g status-style "bg=#282a36,fg=#f8f8f2"
      set -g window-status-format         " #I:#W "
      set -g window-status-current-format " #I:#W "
      set -g window-status-current-style  "bg=#bd93f9,fg=#282a36,bold"
    '';
  };

  programs.oh-my-posh = {
    enable = true;
    enableZshIntegration = true;
    settings = builtins.fromJSON (builtins.readFile ../oh-my-posh-theme.json);
  };

  programs.lsd = {
    enable = true;
    enableZshIntegration = true;
  };

  programs.gh = {
    enable = true;
    # GitHub uses the gh token; GCM (git.nix) still handles Azure DevOps.
    gitCredentialHelper.enable = true;
    settings = {
      git_protocol = "ssh";
      editor = "nvim";
    };
  };

  programs.lazygit = {
    enable = true;
    settings = {
      gui = {
        theme = {
          activeBorderColor = [
            "#89b4fa"
            "bold"
          ];
          inactiveBorderColor = [ "#a6adc8" ];
          optionsTextColor = [ "#89b4fa" ];
          selectedLineBgColor = [ "#313244" ];
          defaultFgColor = [ "#cdd6f4" ];
          unstagedChangesColor = [ "#f38ba8" ];
          stagedChangesColor = [ "#fae3b0" ];
          trackedFgColor = [ "#a6da95" ];
          cherryPickedCommitBgColor = [ "#45475a" ];
          cherryPickedCommitFgColor = [ "#89b4fa" ];
          searchingActiveBorderColor = [ "#f9e2af" ];
        };
      };
    };
  };

}
