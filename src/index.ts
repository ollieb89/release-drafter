import * as core from '@actions/core';
import * as github from '@actions/github';
import { groupPRs, renderReleaseNotes, PR } from './grouping';

async function run(): Promise<void> {
  try {
    const token = core.getInput('token', { required: true });
    const tagPrefix = core.getInput('tag-prefix') || 'v';
    const draft = core.getInput('draft') !== 'false';

    const octokit = github.getOctokit(token);
    const { owner, repo } = github.context.repo;

    // Get latest release tag
    let sinceDate: string | undefined;
    try {
      const { data: latestRelease } = await octokit.rest.repos.getLatestRelease({ owner, repo });
      sinceDate = latestRelease.created_at;
      core.info(`Found latest release: ${latestRelease.tag_name}`);
    } catch {
      core.info('No existing release found — collecting all merged PRs');
    }

    // Get merged PRs
    const { data: pulls } = await octokit.rest.pulls.list({
      owner, repo, state: 'closed', per_page: 100, sort: 'updated', direction: 'desc'
    });

    const merged: PR[] = pulls
      .filter(pr => pr.merged_at && (!sinceDate || new Date(pr.merged_at) > new Date(sinceDate)))
      .map(pr => ({
        number: pr.number,
        title: pr.title,
        labels: pr.labels.map(l => l.name || ''),
        url: pr.html_url,
      }));

    core.info(`Found ${merged.length} merged PRs`);

    const groups = groupPRs(merged);
    const nextVersion = `${tagPrefix}next`;
    const notes = renderReleaseNotes(groups, nextVersion);

    core.info('Release notes:\n' + notes);

    // Create draft release
    await octokit.rest.repos.createRelease({
      owner, repo,
      tag_name: nextVersion,
      name: `Release ${nextVersion}`,
      body: notes,
      draft,
    });

    core.info('Draft release created');
    core.setOutput('release-notes', notes);
  } catch (error) {
    core.setFailed((error as Error).message);
  }
}

run();
