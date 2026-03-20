const core = require('@actions/core');
const github = require('@actions/github');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const DEFAULT_CONFIG = {
  categories: [
    { title: '🚀 Features', labels: ['feature', 'enhancement'], types: ['feat'] },
    { title: '🐛 Bug Fixes', labels: ['bug', 'fix'], types: ['fix'] },
    { title: '⚡ Performance', labels: ['performance'], types: ['perf'] },
    { title: '📚 Documentation', labels: ['documentation', 'docs'], types: ['docs'] },
    { title: '🔧 Maintenance', labels: ['chore', 'ci/cd', 'dependencies'], types: ['chore', 'ci', 'build', 'refactor', 'style'] },
    { title: '🧪 Tests', labels: ['test'], types: ['test'] },
  ],
  template: `## What's Changed\n\n$CHANGES\n\n**Full Changelog**: $COMPARE_URL`,
  version_resolver: {
    major: { labels: ['breaking', 'major'], types: [] },
    minor: { labels: ['feature', 'enhancement'], types: ['feat'] },
    patch: { labels: ['bug', 'fix', 'chore', 'docs'], types: ['fix', 'perf', 'docs', 'chore', 'ci', 'build', 'refactor', 'style', 'test'] },
    default: 'patch'
  }
};

function loadConfig(configPath) {
  try {
    if (fs.existsSync(configPath)) {
      const content = fs.readFileSync(configPath, 'utf8');
      core.info(`Loaded config from ${configPath}`);
      return { ...DEFAULT_CONFIG, ...yaml.load(content) };
    }
  } catch (e) {
    core.warning(`Could not load config: ${e.message}`);
  }
  core.info('Using default config');
  return DEFAULT_CONFIG;
}

function parseConventionalType(title) {
  const match = title.match(/^([a-z]+)(\([^)]*\))?(!)?: /);
  return match ? { type: match[1], breaking: !!match[3] } : null;
}

function categorizePR(pr, config) {
  const prLabels = (pr.labels || []).map(l => l.name.toLowerCase());
  const parsed = parseConventionalType(pr.title || '');

  for (const cat of config.categories || []) {
    const catLabels = (cat.labels || []).map(l => l.toLowerCase());
    const catTypes = (cat.types || []);
    if (catLabels.some(l => prLabels.includes(l))) return cat.title;
    if (parsed && catTypes.includes(parsed.type)) return cat.title;
  }
  return '🔀 Other Changes';
}

function detectBump(prs, config, override) {
  if (override && ['major', 'minor', 'patch'].includes(override)) return override;

  const vr = config.version_resolver || {};
  for (const pr of prs) {
    const prLabels = (pr.labels || []).map(l => l.name.toLowerCase());
    const parsed = parseConventionalType(pr.title || '');
    if (parsed?.breaking) return 'major';
    if ((vr.major?.labels || []).some(l => prLabels.includes(l))) return 'major';
  }
  for (const pr of prs) {
    const prLabels = (pr.labels || []).map(l => l.name.toLowerCase());
    const parsed = parseConventionalType(pr.title || '');
    if ((vr.minor?.labels || []).some(l => prLabels.includes(l))) return 'minor';
    if (parsed && (vr.minor?.types || []).includes(parsed.type)) return 'minor';
  }
  return vr.default || 'patch';
}

function bumpVersion(current, bump, prefix) {
  const clean = current.replace(new RegExp(`^${prefix}`), '').replace(/^v/, '');
  const parts = clean.split('.').map(Number);
  const [major, minor, patch] = parts.length >= 3 ? parts : [0, 0, 0];
  switch (bump) {
    case 'major': return `${prefix}${major + 1}.0.0`;
    case 'minor': return `${prefix}${major}.${minor + 1}.0`;
    default: return `${prefix}${major}.${minor}.${patch + 1}`;
  }
}

function buildReleaseNotes(prs, config, nextVersion, compareUrl) {
  const grouped = {};
  for (const pr of prs) {
    const cat = categorizePR(pr, config);
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(pr);
  }

  const sections = [];
  const orderedCats = (config.categories || []).map(c => c.title);
  const allCats = [...new Set([...orderedCats, ...Object.keys(grouped)])];

  for (const cat of allCats) {
    if (!grouped[cat]) continue;
    const items = grouped[cat].map(pr =>
      `- ${pr.title} by @${pr.user?.login || 'unknown'} in [#${pr.number}](${pr.html_url})`
    ).join('\n');
    sections.push(`### ${cat}\n${items}`);
  }

  const changes = sections.join('\n\n');
  const template = config.template || DEFAULT_CONFIG.template;
  return template
    .replace('$CHANGES', changes)
    .replace('$NEXT_VERSION', nextVersion)
    .replace('$COMPARE_URL', compareUrl || '');
}

async function run() {
  try {
    const token = core.getInput('token');
    const configPath = core.getInput('config-path');
    const publish = core.getInput('publish') === 'true';
    const prefix = core.getInput('tag-prefix') || 'v';
    const bumpOverride = core.getInput('bump');

    const octokit = github.getOctokit(token);
    const { owner, repo } = github.context.repo;

    // Get latest release tag
    let latestTag = null;
    let latestSha = null;
    try {
      const { data: latest } = await octokit.rest.repos.getLatestRelease({ owner, repo });
      latestTag = latest.tag_name;
      const { data: tagData } = await octokit.rest.git.getRef({ owner, repo, ref: `tags/${latestTag}` });
      latestSha = tagData.object.sha;
      core.info(`Latest release: ${latestTag}`);
    } catch (e) {
      core.info('No existing releases found — starting from v0.0.0');
      latestTag = `${prefix}0.0.0`;
    }

    // Get merged PRs since last release
    const { data: commits } = await octokit.rest.repos.listCommits({
      owner, repo,
      since: latestSha ? undefined : undefined,
      per_page: 100
    });

    // Find merged PRs since latest release
    let mergedPRs = [];
    const query = latestSha
      ? `repo:${owner}/${repo} is:pr is:merged merged:>=${new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()}`
      : `repo:${owner}/${repo} is:pr is:merged`;

    const searchResult = await octokit.rest.search.issuesAndPullRequests({
      q: query,
      sort: 'updated',
      order: 'desc',
      per_page: 50
    });

    // Filter PRs merged after last release
    if (latestSha) {
      const { data: compareData } = await octokit.rest.repos.compareCommits({
        owner, repo,
        base: latestTag,
        head: 'HEAD'
      }).catch(() => ({ data: { commits: [] } }));

      const commitShas = new Set(compareData.commits?.map(c => c.sha) || []);
      for (const pr of searchResult.data.items) {
        const { data: prData } = await octokit.rest.pulls.get({
          owner, repo, pull_number: pr.number
        }).catch(() => ({ data: null }));
        if (prData?.merge_commit_sha && commitShas.has(prData.merge_commit_sha)) {
          mergedPRs.push({ ...pr, ...prData });
        }
      }
    } else {
      for (const pr of searchResult.data.items.slice(0, 20)) {
        const { data: prData } = await octokit.rest.pulls.get({
          owner, repo, pull_number: pr.number
        }).catch(() => ({ data: null }));
        if (prData) mergedPRs.push({ ...pr, ...prData });
      }
    }

    core.info(`Found ${mergedPRs.length} merged PRs`);

    const fullPath = path.join(process.env.GITHUB_WORKSPACE || '.', configPath);
    const config = loadConfig(fullPath);
    const bump = detectBump(mergedPRs, config, bumpOverride);
    const nextVersion = bumpVersion(latestTag, bump, prefix);

    core.info(`Version bump: ${bump} → ${nextVersion}`);

    const { data: repoData } = await octokit.rest.repos.get({ owner, repo });
    const defaultBranch = repoData.default_branch;
    const compareUrl = latestTag !== `${prefix}0.0.0`
      ? `https://github.com/${owner}/${repo}/compare/${latestTag}...${nextVersion}`
      : `https://github.com/${owner}/${repo}/commits/${defaultBranch}`;

    const body = buildReleaseNotes(mergedPRs, config, nextVersion, compareUrl);

    // Find existing draft release
    const { data: releases } = await octokit.rest.repos.listReleases({ owner, repo, per_page: 10 });
    const existingDraft = releases.find(r => r.draft && r.tag_name === nextVersion);

    let release;
    if (existingDraft) {
      const { data } = await octokit.rest.repos.updateRelease({
        owner, repo,
        release_id: existingDraft.id,
        body,
        draft: !publish,
        name: nextVersion,
      });
      release = data;
      core.info(`Updated existing draft: ${release.html_url}`);
    } else {
      const { data } = await octokit.rest.repos.createRelease({
        owner, repo,
        tag_name: nextVersion,
        name: nextVersion,
        body,
        draft: !publish,
        prerelease: false,
        generate_release_notes: false,
      });
      release = data;
      core.info(`Created draft release: ${release.html_url}`);
    }

    await core.summary
      .addHeading('📦 Release Drafter')
      .addRaw(`**Next version:** \`${nextVersion}\` (${bump} bump)\n`)
      .addRaw(`**PRs included:** ${mergedPRs.length}\n`)
      .addRaw(`**Draft URL:** ${release.html_url}\n`)
      .addRaw(`\n---\n${body}`)
      .write();

    core.setOutput('release-id', String(release.id));
    core.setOutput('release-url', release.html_url);
    core.setOutput('next-version', nextVersion);
    core.setOutput('release-body', body);

    core.info(`✅ Draft release ready: ${release.html_url}`);
  } catch (err) {
    core.setFailed(`Action failed: ${err.message}`);
  }
}

run();
