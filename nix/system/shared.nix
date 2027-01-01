{ pkgs, ... }:
let
  # Brave External Extensions (triggers installation prompt on browser start).
  # Installed in the all-users dir: macOS TCC blocks the per-user dir
  # (~/Library/Application Support/BraveSoftware/Brave-Browser) for every process.
  # Brave keeps Chromium's Google-branded all-users path; it never reads a
  # BraveSoftware dir under /Library (https://github.com/brave/brave-browser/issues/1710).
  braveExternalExtensionsDir = "/Library/Application Support/Google/Chrome/External Extensions";
  braveStaleExternalExtensionsDir = "/Library/Application Support/BraveSoftware/Brave-Browser/External Extensions";
  braveExternalExtensions = {
    dbepggeogbaibhgnhhndojpepiihcmeb = "Vimium";
    pejdijmoenmkgeppbflobdenhhabjlaj = "iCloud Passwords";
  };
  braveExternalExtensionJson = pkgs.writeText "brave-external-extension.json" (
    builtins.toJSON {
      external_update_url = "https://clients2.google.com/service/update2/crx";
    }
  );
in
{
  imports = [
    ./base.nix
  ];

  system.activationScripts.postActivation.text = ''
    echo "setting up Brave external extensions..."
    rm -rf "${braveStaleExternalExtensionsDir}"
    rmdir -p "$(dirname "${braveStaleExternalExtensionsDir}")" 2>/dev/null || true
    mkdir -p "${braveExternalExtensionsDir}"
    ${pkgs.lib.concatMapStringsSep "\n" (id: ''
      install -m 644 ${braveExternalExtensionJson} "${braveExternalExtensionsDir}/${id}.json"
    '') (builtins.attrNames braveExternalExtensions)}
  '';

  # Used for backwards compatibility
  system.stateVersion = 5;

  # Platform (both Macs are Apple Silicon)
  nixpkgs.hostPlatform = "aarch64-darwin";

  # Shared system packages
  environment.systemPackages = [ ];

  # Shared macOS defaults
  system.defaults = {
    finder.AppleShowAllFiles = true;
    CustomUserPreferences = {
      NSGlobalDomain = {
        WebKitDeveloperExtras = true;
      };
      "com.apple.finder" = {
        ShowExternalHardDrivesOnDesktop = true;
        ShowHardDrivesOnDesktop = true;
        ShowMountedServersOnDesktop = true;
        ShowRemovableMediaOnDesktop = true;
        _FXSortFoldersFirst = true;
        FXDefaultSearchScope = "SCcf";
      };
      "com.apple.desktopservices" = {
        DSDontWriteNetworkStores = true;
        DSDontWriteUSBStores = true;
      };
      "com.apple.screencapture" = {
        location = "~/Documents/Screenshots";
        type = "png";
      };
      # Brave Browser settings and policies
      # Installed via Homebrew to preserve Apple code signature for iCloud Passwords
      "com.brave.Browser" = {
        # Disable Sparkle auto-updates (Homebrew manages updates)
        SUAutomaticallyUpdate = false;
        SUEnableAutomaticChecks = false;
        # Enterprise policies (Chromium-based)
        # Disable background mode (equivalent to --disable-background-networking)
        BackgroundModeEnabled = false;
        # Disable built-in password manager onboarding (using iCloud Passwords instead)
        PasswordManagerEnabled = false;
        # Disable payment autofill to cloud storage
        AutofillCreditCardEnabled = false;
        # Note: ExtensionSettings doesn't work here - Brave reads enterprise policies
        # from /Library/Managed Preferences/, not user defaults. Extensions are managed
        # via External Extensions JSON files (system.activationScripts above) instead.
      };
    };
    NSGlobalDomain = {
      AppleShowScrollBars = "Always";
      "com.apple.keyboard.fnState" = true;
    };
    controlcenter.Bluetooth = true;
    controlcenter.Sound = true;
  };

  # Shared homebrew config
  homebrew = {
    enable = true;
    # Upgrades are applied at switch (activation), not at update time.
    # scripts/update.sh runs `brew update` to fetch new versions (the "find
    # upgrades" step); `darwin-rebuild switch` then upgrades formulae, casks,
    # and Mac App Store apps.
    onActivation.upgrade = true;
    onActivation.autoUpdate = false; # switch never runs `brew update`; update.sh does that
    global.autoUpdate = false; # no implicit 5-min brew auto-update on manual commands
    # Remove brews/casks that are not declared here. "uninstall" keeps app
    # settings; "zap" would also trash them.
    onActivation.cleanup = "uninstall";

    brews = [
      "mas"
    ];
    casks = [
      # Sparkle self-updater is disabled (see CustomUserPreferences above), so
      # greedy is required for the switch to upgrade it.
      {
        name = "brave-browser";
        greedy = true;
      }
      "ghostty"
    ];
    # Cleanup also uninstalls App Store apps that are not listed here, so list
    # every App Store app to keep, including the free Apple apps.
    masApps = {
      "Amazon Kindle" = 302584613;
      Xcode = 497799835;
      Keynote = 361285480;
      Numbers = 361304891;
      Pages = 361309726;
      iMovie = 408981434;
      GarageBand = 682658836;
    };
  };
}
