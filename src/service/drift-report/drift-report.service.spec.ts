import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DriftCheck } from '../../types/drift-check.ts';
import {
  STALE_AFTER_HOURS,
  findProblems,
  formatReport,
} from './drift-report.service.ts';

const now = new Date('2026-12-01T07:00:00Z');
const mentionUserIds = ['1180928122535817350', '1180928122535817351'];

function check(overrides: Partial<DriftCheck> = {}): DriftCheck {
  return {
    repository: 'aws-iac',
    workflowUrl:
      'https://github.com/gi-org-pl/aws-iac/actions/workflows/drift.yaml',
    workflowState: 'active',
    latestRun: {
      url: 'https://github.com/gi-org-pl/aws-iac/actions/runs/1',
      conclusion: 'success',
      finishedAt: '2026-12-01T03:59:00Z',
    },
    ...overrides,
  };
}

describe('findProblems', () => {
  it('finds nothing when the latest run is recent and successful', () => {
    assert.deepEqual(findProblems(check(), now), []);
  });

  it('reports a failed run', () => {
    const failed = check({
      latestRun: { ...check().latestRun!, conclusion: 'failure' },
    });

    assert.deepEqual(findProblems(failed, now), [
      {
        kind: 'failed',
        conclusion: 'failure',
        finishedAt: '2026-12-01T03:59:00Z',
      },
    ]);
  });

  it('reports a cancelled run as failed', () => {
    const cancelled = check({
      latestRun: { ...check().latestRun!, conclusion: 'cancelled' },
    });

    assert.deepEqual(
      findProblems(cancelled, now).map(({ kind }) => kind),
      ['failed'],
    );
  });

  it('reports a run older than the threshold as stale', () => {
    const finishedAt = new Date(
      now.getTime() - STALE_AFTER_HOURS * 3_600_000,
    ).toISOString();
    const stale = check({
      latestRun: { ...check().latestRun!, finishedAt },
    });

    assert.deepEqual(findProblems(stale, now), [
      { kind: 'stale', hours: STALE_AFTER_HOURS },
    ]);
  });

  it('does not report a run just under the threshold', () => {
    const finishedAt = new Date(
      now.getTime() - (STALE_AFTER_HOURS * 3_600_000 - 60_000),
    ).toISOString();
    const recent = check({
      latestRun: { ...check().latestRun!, finishedAt },
    });

    assert.deepEqual(findProblems(recent, now), []);
  });

  it('reports a workflow that never finished a run', () => {
    assert.deepEqual(findProblems(check({ latestRun: null }), now), [
      { kind: 'never-ran' },
    ]);
  });

  it('reports a disabled workflow together with its stale failed run', () => {
    const disabled = check({
      workflowState: 'disabled_inactivity',
      latestRun: {
        url: 'https://github.com/gi-org-pl/aws-iac/actions/runs/1',
        conclusion: 'failure',
        finishedAt: '2026-10-01T03:59:00Z',
      },
    });

    assert.deepEqual(
      findProblems(disabled, now).map(({ kind }) => kind),
      ['disabled', 'stale', 'failed'],
    );
  });
});

describe('formatReport', () => {
  it('reports a pass without mentions when every drift check is fine', () => {
    assert.equal(
      formatReport(
        [check(), check({ repository: 'github-iac' })],
        now,
        mentionUserIds,
      ),
      '✅ **IaC drift check passed: no drift in 2 repositories**',
    );
  });

  it('uses the singular noun in a pass for a single repository', () => {
    assert.equal(
      formatReport([check()], now, mentionUserIds),
      '✅ **IaC drift check passed: no drift in 1 repository**',
    );
  });

  it('lists only the repositories with problems, sorted by name', () => {
    const report = formatReport(
      [
        check(),
        check({
          repository: 'github-iac',
          latestRun: {
            url: 'https://github.com/gi-org-pl/github-iac/actions/runs/2',
            conclusion: 'failure',
            finishedAt: '2026-12-01T03:35:54Z',
          },
        }),
        check({
          repository: 'cloudflare-iac',
          workflowUrl:
            'https://github.com/gi-org-pl/cloudflare-iac/actions/workflows/drift.yaml',
          latestRun: null,
        }),
      ],
      now,
      mentionUserIds,
    );

    assert.equal(
      report,
      [
        '⚠️ **IaC drift check: issues in 2 of 3 repositories**',
        '- **cloudflare-iac**: no completed runs · [View workflow](https://github.com/gi-org-pl/cloudflare-iac/actions/workflows/drift.yaml)',
        '- **github-iac**: last run failed (01 Dec, 04:35 CET) · [View run](https://github.com/gi-org-pl/github-iac/actions/runs/2)',
        '_A failed run means either a change made outside OpenTofu or an error in the check itself._',
        '<@1180928122535817350> <@1180928122535817351>',
      ].join('\n'),
    );
  });

  it('leaves out the mention line when nobody is listed', () => {
    const report = formatReport([check({ latestRun: null })], now, []);

    assert.doesNotMatch(report, /<@/);
    assert.match(report, /the check itself\._$/);
  });

  it('shows the conclusion of a run that ended without failing', () => {
    const report = formatReport(
      [
        check({
          latestRun: { ...check().latestRun!, conclusion: 'cancelled' },
        }),
      ],
      now,
      mentionUserIds,
    );

    assert.match(report, /last run `cancelled` \(01 Dec, 04:59 CET\)/);
  });

  it('uses the singular noun for a single repository', () => {
    const report = formatReport(
      [check({ latestRun: null })],
      now,
      mentionUserIds,
    );

    assert.match(report, /issues in 1 of 1 repository\*\*/);
  });
});
