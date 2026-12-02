import { createGitHub } from './github.ts';
import { formatReport, type DriftCheck } from './report.ts';

const DRIFT_WORKFLOW_PATH = /^\.github\/workflows\/drift\.ya?ml$/;
const SUPPRESS_EMBEDS = 1 << 2;

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }

  return value;
}

async function sendToDiscord(webhookUrl: string, content: string) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content,
      allowed_mentions: { parse: [] },
      flags: SUPPRESS_EMBEDS,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Discord webhook returned ${response.status}: ${await response.text()}`,
    );
  }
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

const report = formatReport(checks, new Date());

if (!report) {
  console.log('Every drift check passed.');
} else if (webhookUrl) {
  await sendToDiscord(webhookUrl, report);
  console.log('Report sent to Discord.');
} else {
  console.log(report);
}
