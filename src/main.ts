import { WATCHERS } from './config/watchers.ts';
import { sendToDiscord } from './infra/discord/discord.client.ts';
import { createGitHub } from './infra/github/github.client.ts';
import { formatReport } from './service/drift-report/drift-report.service.ts';
import type { DriftCheck } from './types/drift-check.ts';

const DRIFT_WORKFLOW_PATH = /^\.github\/workflows\/drift\.ya?ml$/;

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }

  return value;
}

const dryRun = process.argv.includes('--dry-run');
const org = requireEnv('GITHUB_REPOSITORY_OWNER');
const github = createGitHub(requireEnv('GITHUB_TOKEN'));
const webhookUrl = dryRun ? null : requireEnv('DISCORD_WEBHOOK_URL');

const repositories = await github.listRepositories(org);
const checks: DriftCheck[] = [];

for (const repository of repositories) {
  if (repository.archived) {
    continue;
  }

  const workflows = await github.listWorkflows(org, repository.name);
  const workflow = workflows.find(({ path }) => DRIFT_WORKFLOW_PATH.test(path));

  if (!workflow) {
    continue;
  }

  const run = await github.findLatestCompletedRun(
    org,
    repository.name,
    workflow.id,
    repository.default_branch,
  );

  console.log(
    `${repository.name}: workflow ${workflow.state}, latest run ${run ? `${run.conclusion} at ${run.updated_at}` : 'none'}`,
  );

  checks.push({
    repository: repository.name,
    workflowUrl: workflow.html_url,
    workflowState: workflow.state,
    latestRun: run && {
      url: run.html_url,
      conclusion: run.conclusion,
      finishedAt: run.updated_at,
    },
  });
}

console.log(
  `Found ${checks.length} drift workflows in ${repositories.length} repositories of ${org}.`,
);

if (checks.length === 0) {
  throw new Error(
    `No drift workflows found in ${org}. Check that the token can read Actions in its repositories.`,
  );
}

const mentionUserIds = WATCHERS.map(({ discordUserId }) => discordUserId);
const report = formatReport(checks, new Date(), mentionUserIds);

if (webhookUrl) {
  await sendToDiscord(webhookUrl, report, mentionUserIds);
  console.log('Report sent to Discord.');
} else {
  console.log(report);
}
