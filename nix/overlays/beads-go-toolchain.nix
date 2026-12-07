# WORKAROUND (all platforms): beads fails to build with Go 1.27.4 or newer.
#
# The beads default.nix sets the go.mod `go` line to the nixpkgs Go version,
# but keeps `toolchain go1.27.4`. When the toolchain line is not newer than
# the `go` line, Go treats go.mod as untidy and refuses to build
# ("go: updates to go.mod needed"). Drop the toolchain line too.
#
# Apply after inputs.beads.overlays.default.
# TODO: remove when the upstream default.nix also drops the toolchain line.
_final: prev: {
  beads-unwrapped = prev.beads-unwrapped.overrideAttrs (old: {
    postPatch = old.postPatch + ''
      go mod edit -toolchain=none
    '';
  });
}
