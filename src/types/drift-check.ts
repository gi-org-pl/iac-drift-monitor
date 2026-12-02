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
