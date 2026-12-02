export const STALE_AFTER_HOURS = 36;

export interface DriftRun {
  url: string;
  conclusion: string | null;
  finishedAt: string;
}

export interface DriftCheck {
  repository: string;
  workflowUrl: string;
  workflowState: string;
  latestRun: DriftRun | null;
}

export type Problem =
  | { kind: 'disabled'; state: string }
  | { kind: 'never-ran' }
  | { kind: 'stale'; hours: number }
  | { kind: 'failed'; conclusion: string; finishedAt: string };

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Warsaw',
  timeZoneName: 'short',
});

export function findProblems(check: DriftCheck, now: Date): Problem[] {
  const problems: Problem[] = [];

  if (check.workflowState !== 'active') {
    problems.push({ kind: 'disabled', state: check.workflowState });
  }

  const run = check.latestRun;
  if (!run) {
    problems.push({ kind: 'never-ran' });
    return problems;
  }

  const hours = Math.floor(
    (now.getTime() - Date.parse(run.finishedAt)) / 3_600_000,
  );
  if (hours >= STALE_AFTER_HOURS) {
    problems.push({ kind: 'stale', hours });
  }

  if (run.conclusion !== 'success') {
    problems.push({
      kind: 'failed',
      conclusion: run.conclusion ?? 'unknown',
      finishedAt: run.finishedAt,
    });
  }

  return problems;
}

function describe(problem: Problem): string {
  switch (problem.kind) {
    case 'disabled':
      return `workflow disabled (\`${problem.state}\`)`;
    case 'never-ran':
      return 'no completed runs';
    case 'stale':
      return `no run in ${problem.hours} h`;
    case 'failed': {
      const result =
        problem.conclusion === 'failure'
          ? 'failed'
          : `\`${problem.conclusion}\``;

      return `last run ${result} (${dateFormat.format(new Date(problem.finishedAt))})`;
    }
  }
}

function formatLine(check: DriftCheck, problems: Problem[]): string {
  const reasons = problems.map(describe).join('; ');
  const link = check.latestRun
    ? `[View run](${check.latestRun.url})`
    : `[View workflow](${check.workflowUrl})`;

  return `- **${check.repository}**: ${reasons} · ${link}`;
}

export function formatReport(checks: DriftCheck[], now: Date): string | null {
  const findings = checks
    .map((check) => ({ check, problems: findProblems(check, now) }))
    .filter(({ problems }) => problems.length > 0)
    .sort((a, b) => a.check.repository.localeCompare(b.check.repository));

  if (findings.length === 0) {
    return null;
  }

  const total = checks.length;
  const noun = total === 1 ? 'repository' : 'repositories';

  return [
    `⚠️ **IaC drift check: issues in ${findings.length} of ${total} ${noun}**`,
    ...findings.map(({ check, problems }) => formatLine(check, problems)),
    '_A failed run means either a change made outside OpenTofu or an error in the check itself._',
  ].join('\n');
}
