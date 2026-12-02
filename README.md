![iac-drift-monitor header](.github/image/header.png)

# iac-drift-monitor

Posts to Discord when an OpenTofu drift check in the `gi-org-pl` organization fails.

Every day at 07:13 UTC, it reads the latest run of `.github/workflows/drift.yaml` in each repository and reports checks
that failed, have not run for 36 hours, or are disabled.

## Development

```shell
npm ci
npm test
npm run typecheck
npm run format
GITHUB_REPOSITORY_OWNER=gi-org-pl GITHUB_TOKEN="$(gh auth token)" npm run dry-run
```
