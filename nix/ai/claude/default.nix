{
  pkgs,
  lib,
  config,
  ...
}:
let
  lspServers = import ../../lsp-servers.nix { inherit pkgs; };
  home = config.home.homeDirectory;

  # Azure DevOps targets. nix generates ~/.claude/ado/configs/<org>-<project>.json
  # from each entry below. To add a target, append an entry and rebuild.
  # Schema is documented in ./ado-cli-reference.md.
  adoConfigs = [
    {
      org = "urholm";
      organizationUrl = "https://dev.azure.com/urholm";
      project = "Devkunt";
      process = "Devkunt Agile";
      processBase = "Agile";
      azureConfigDir = "${home}/git/urholm/.az";
      repositories = [
        "devkunt-backend"
        "devkunt-frontend"
        "Devkunt.wiki"
      ];
      workItemTypes = [
        "Epic"
        "Feature"
        "User Story"
        "Task"
        "Bug"
      ];
      notes = "Agility event platform; backend/frontend consolidating to a monorepo.";
    }
    {
      org = "imdidev";
      organizationUrl = "https://dev.azure.com/imdidev";
      project = "Bosettingsprosjekt";
      process = "Bosettingsprosjekt Agile";
      processBase = "Agile";
      azureConfigDir = "${home}/git/imdidev/.az";
      repositories = [ "bosetting-backend" ];
      workItemTypes = [
        "Epic"
        "Feature"
        "User Story"
        "Task"
        "Bug"
      ];
      notes = "IMDi Bosetting (Saksbehandling). Pipeline 517 = Saksbehandling Backend Build&Release.";
    }
    # Add more orgs/projects here.
  ];

  adoConfigFiles = builtins.listToAttrs (
    map (
      c: lib.nameValuePair ".claude/ado/configs/${c.org}-${c.project}.json" { text = builtins.toJSON c; }
    ) adoConfigs
  );
in
{
  programs.rtk.claudeCode = {
    enable = true;
    baseSettings = ./settings.json;
  };

  home.file = {
    ".claude/.lsp.json".source = lspServers.claudeLspJson;
    ".claude/statusline-command.sh".source = ./statusline-command.sh;
    ".claude/ado-cli-reference.md".source = ./ado-cli-reference.md;
    ".claude/dotnet-reference.md".source = ../shared/dotnet-reference.md;
    ".claude/scripts-reference.md".source = ../shared/scripts-reference.md;
    ".claude/pr-review.md".source = ./pr-review.md;
    ".claude/skills/pr-review/SKILL.md".source = ./skills/pr-review/SKILL.md;
    ".claude/skills/kickoff/SKILL.md".source = ./skills/kickoff/SKILL.md;
    ".claude/skills/standup/SKILL.md".source = ./skills/standup/SKILL.md;
    ".claude/skills/error-reduction/SKILL.md".source = ./skills/error-reduction/SKILL.md;
    ".claude/skills/i-have-adhd/SKILL.md".source = ./skills/i-have-adhd/SKILL.md;
    ".claude/skills/i-have-adhd/LICENSE".source = ./skills/i-have-adhd/LICENSE;
    ".claude/agents/pr-review.md".source = ./agents/pr-review.md;
    ".claude/agents/azure-app-triage.md".source = ./agents/azure-app-triage.md;
    ".claude/ado/Ado.Common.ps1".source = ./ado/Ado.Common.ps1;
    ".claude/ado/backlog.schema.json".source = ./ado/backlog.schema.json;
    ".claude/ado/New-AdoWorkItem.ps1".source = ./ado/New-AdoWorkItem.ps1;
    ".claude/ado/Import-AdoBacklog.ps1".source = ./ado/Import-AdoBacklog.ps1;
    ".claude/ado/Set-AdoBacklogOrder.ps1".source = ./ado/Set-AdoBacklogOrder.ps1;
    ".claude/ado/Export-AdoBacklog.ps1".source = ./ado/Export-AdoBacklog.ps1;
  }
  // adoConfigFiles;
}
