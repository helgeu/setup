# WORKAROUND (darwin): nixpkgs ships Rider 2026.2.4, marked insecure.
#
# 2026.2.4 bundles a vulnerable .NET runtime (CVE-2026-111497,
# CVE-2026-114938). JetBrains fixed both in 2026.3.0.2. nixpkgs cannot update
# because 2026.3 needs libsoup_2_4 and webkitgtk_4_0 on Linux, see
# https://github.com/NixOS/nixpkgs/issues/590447. The darwin dmg does not need
# them, so take the fixed dmg here.
#
# TODO: when the warning below fires, remove this overlay.
_final: prev:
let
  version = "2026.3.0.2";
in
prev.lib.optionalAttrs prev.stdenv.hostPlatform.isDarwin {
  rider =
    prev.lib.warnIf (prev.lib.versionAtLeast prev.rider.version version)
      "overlays/rider.nix: nixpkgs has rider ${prev.rider.version}; remove this overlay."
      (
        prev.rider.overrideAttrs (old: {
          inherit version;
          src = prev.fetchurl {
            url = "https://download.jetbrains.com/rider/JetBrains.Rider-${version}-aarch64.dmg";
            hash = "sha256-CcQc4POqXcPff9FMwALypz4EkOXIX4aa1ykt5E4JO7w=";
          };
          passthru = old.passthru // {
            buildNumber = "263.7307.355";
          };
          meta = old.meta // {
            knownVulnerabilities = [ ];
          };
        })
      );
}
