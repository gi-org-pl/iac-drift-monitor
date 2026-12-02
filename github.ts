const API_URL = 'https://api.github.com';
const PAGE_SIZE = 100;

export interface Repository {
  name: string;
  default_branch: string;
  archived: boolean;
}

export interface Workflow {
  id: number;
  path: string;
  state: string;
  html_url: string;
}

export interface WorkflowRun {
  html_url: string;
  conclusion: string | null;
  updated_at: string;
}

export interface GitHub {
  listRepositories(org: string): Promise<Repository[]>;
  listWorkflows(org: string, repository: string): Promise<Workflow[]>;
  findLatestCompletedRun(
    org: string,
    repository: string,
    workflowId: number,
    branch: string,
  ): Promise<WorkflowRun | null>;
}

export function createGitHub(token: string): GitHub {
  async function get<T>(path: string): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'iac-drift-monitor',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (!response.ok) {
      throw new Error(
        `GET ${path} returned ${response.status}: ${await response.text()}`,
      );
    }

    return (await response.json()) as T;
  }

  return {
    async listRepositories(org) {
      const repositories: Repository[] = [];

      for (let page = 1; ; page++) {
        const batch = await get<Repository[]>(
          `/orgs/${org}/repos?type=all&per_page=${PAGE_SIZE}&page=${page}`,
        );
        repositories.push(...batch);

        if (batch.length < PAGE_SIZE) {
          return repositories;
        }
      }
    },

    async listWorkflows(org, repository) {
      const { workflows } = await get<{ workflows: Workflow[] }>(
        `/repos/${org}/${repository}/actions/workflows?per_page=${PAGE_SIZE}`,
      );

      return workflows;
    },

    async findLatestCompletedRun(org, repository, workflowId, branch) {
      const query = new URLSearchParams({
        branch,
        status: 'completed',
        exclude_pull_requests: 'true',
        per_page: '1',
      });
      const { workflow_runs } = await get<{ workflow_runs: WorkflowRun[] }>(
        `/repos/${org}/${repository}/actions/workflows/${workflowId}/runs?${query}`,
      );

      return workflow_runs[0] ?? null;
    },
  };
}
