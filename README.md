![iac-drift-monitor header](.github/image/header.png)

# iac-drift-monitor

Every morning, this script posts a Discord message when one of the nightly OpenTofu drift checks in the `gi-org-pl`
organization needs attention. When every check is green, it stays silent.

## What it checks

The script lists all non-archived repositories of the organization and picks the ones with a
`.github/workflows/drift.yaml` (or `drift.yml`) workflow. Today these are `github-iac`, `cloudflare-iac` and `aws-iac`.
A new IaC repository with the same workflow is picked up without any change here.

For each drift workflow it reads the latest completed run on the default branch, whatever started it. A manual rerun
after a fix therefore clears the alert. A repository is reported when:

| Problem   | When                                                                             |
| --------- | -------------------------------------------------------------------------------- |
| Failed    | the latest run did not succeed (`failure`, `cancelled`, `timed_out` and so on)   |
| Stale     | the latest run finished 36 hours ago or earlier, so two nightly runs are missing |
| Never ran | the workflow has no completed run on the default branch                          |
| Disabled  | the workflow is not `active`, for example `disabled_inactivity`                  |

A drift job fails both when the plan has changes and when the check itself breaks, for example on an expired token.
[run-tofu-action](https://github.com/gi-org-pl/run-tofu-action) runs as a single step, so the GitHub API cannot tell
the two apart. The message says that the check failed and links the run, where the log shows which one it was.

The script keeps no state. While a check stays red, the message comes back every morning.

The workflow itself fails, and GitHub sends its usual e-mail, when the script finds no drift workflow at all, when a
GitHub API call fails, or when Discord rejects the message. A quiet channel therefore means that the checks passed,
not that the monitor broke.

## Schedule

`drift_monitor.yaml` runs at 07:13 UTC (08:13 in winter and 09:13 in summer in Warsaw), well after the drift jobs that
start between 03:17 and 03:47 UTC. To run it now:

```shell
gh workflow run drift_monitor.yaml -R gi-org-pl/iac-drift-monitor
```

## Setup

### GitHub App

The drift repositories are private, so the default `GITHUB_TOKEN` of this repository cannot read their runs. The
script uses a token of a dedicated GitHub App that can only read Actions.

1. In the organization settings, open _Developer settings_ > _GitHub Apps_ > _New GitHub App_.
2. Name it `GI IaC Drift Monitor`, set the homepage to this repository and turn the webhook off.
3. Under _Repository permissions_, set _Actions_ to _Read-only_. _Metadata_ becomes read-only by itself. Leave
   everything else at _No access_.
4. Allow installing it only on this account and create it.
5. Generate a private key, and install the app on `gi-org-pl` with access to _All repositories_. A repository that the
   app cannot see is skipped without a warning.

### Secrets and variables

| Name                            | Kind     | Value                                                 |
| ------------------------------- | -------- | ----------------------------------------------------- |
| `DRIFT_MONITOR_APP_CLIENT_ID`   | variable | client ID of the GitHub App                           |
| `DRIFT_MONITOR_APP_PRIVATE_KEY` | secret   | private key of the GitHub App (the whole `.pem` file) |
| `DISCORD_WEBHOOK_URL`           | secret   | webhook of the Discord channel that gets the alerts   |

Create the Discord webhook in the channel settings, under _Integrations_ > _Webhooks_. Then:

```shell
gh variable set DRIFT_MONITOR_APP_CLIENT_ID -R gi-org-pl/iac-drift-monitor --body '<client ID>'
gh secret set DRIFT_MONITOR_APP_PRIVATE_KEY -R gi-org-pl/iac-drift-monitor < path/to/private-key.pem
gh secret set DISCORD_WEBHOOK_URL -R gi-org-pl/iac-drift-monitor
```

## Running locally

With Node.js 24 and a GitHub CLI login that can read the drift repositories:

```shell
npm ci
GITHUB_REPOSITORY_OWNER=gi-org-pl GITHUB_TOKEN="$(gh auth token)" npm run dry-run
```

`--dry-run` prints the message instead of sending it, so no `DISCORD_WEBHOOK_URL` is needed.

## Development

The script is written in TypeScript and runs without a build step, because Node.js 24 strips the types itself. Only
syntax that can be erased is allowed (no `enum`, `namespace` or constructor parameter properties), and local imports
keep their `.ts` extension. `tsc` only checks the types.

```shell
npm test
npm run typecheck
npm run format:check
```
