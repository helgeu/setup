# WORKAROUND (all platforms): the official Aspire flake ships an old CLI.
#
# github:microsoft/aspire#aspire-cli reads eng/nix/versions.json, which lags the
# releases: tag v17.0.0 pins CLI 13.6.2, and main pins 13.6.4. Aspire 17
# AppHosts need the 17 CLI bundle (ASPIRE009/ASPIRE013).
#
# Use Microsoft's own eng/nix/package.nix from the v17.0.0 tag, but pass our
# manifest. Regenerate the manifest with that tag's eng/nix/update-versions.sh:
#   update-versions.sh --version <ver> --output-path overlays/aspire-cli-versions.json
#
# TODO: when the official manifest reaches the version below, remove this
# overlay and the manifest, and use the flake package directly.
aspire: final: _prev: {
  aspire-cli = final.callPackage "${aspire}/eng/nix/package.nix" {
    manifest = builtins.fromJSON (builtins.readFile ./aspire-cli-versions.json);
  };
}
