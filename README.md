![iac-drift-monitor header](.github/image/header.png)

# iac-drift-monitor

Posts the result of the OpenTofu drift checks in the `gi-org-pl` organization to Discord.

Every day at 07:13 UTC, it reads the latest run of `.github/workflows/drift.yaml` in each repository and reports checks
that failed, have not run for 36 hours, or are disabled. When there are any, it tags the people listed in
[`src/config/watchers.ts`](src/config/watchers.ts). Otherwise, it posts that every check passed.

## Development

```shell
npm ci
npm test
npm run typecheck
npm run format
GITHUB_REPOSITORY_OWNER=gi-org-pl GITHUB_TOKEN="$(gh auth token)" npm run dry-run
```
