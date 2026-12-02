import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STALE_AFTER_HOURS,
  findProblems,
  formatReport,
  type DriftCheck,
} from './report.ts';

const now = new Date('2026-12-01T07:00:00Z');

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
  it('returns null when every drift check is fine', () => {
    assert.equal(formatReport([check()], now), null);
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
    );

    assert.equal(
      report,
      [
        '⚠️ **Drift check IaC wymaga uwagi** (2 z 3 repozytoriów)',
        '- **cloudflare-iac**: drift check nie zakończył się jeszcze ani razu · [workflow](https://github.com/gi-org-pl/cloudflare-iac/actions/workflows/drift.yaml)',
        '- **github-iac**: ostatni drift check nie przeszedł (`failure`, 01.12, 04:35) · [szczegóły](https://github.com/gi-org-pl/github-iac/actions/runs/2)',
        '',
        'Nieudany drift check oznacza zmianę zrobioną poza OpenTofu albo błąd samego checku. Szczegóły są w logach przebiegu.',
      ].join('\n'),
    );
  });

  it('uses the singular noun for a single repository', () => {
    const report = formatReport([check({ latestRun: null })], now);

    assert.match(report ?? '', /\(1 z 1 repozytorium\)/);
  });
});
