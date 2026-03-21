"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.groupPRs = groupPRs;
exports.renderReleaseNotes = renderReleaseNotes;
function groupPRs(prs) {
    const groups = { features: [], bugs: [], other: [] };
    for (const pr of prs) {
        const labels = pr.labels.map(l => l.toLowerCase());
        if (labels.some(l => ['enhancement', 'feature', 'feat'].includes(l))) {
            groups.features.push(pr);
        }
        else if (labels.some(l => ['bug', 'fix', 'bugfix'].includes(l))) {
            groups.bugs.push(pr);
        }
        else {
            groups.other.push(pr);
        }
    }
    return groups;
}
function renderReleaseNotes(groups, version) {
    if (groups.features.length === 0 && groups.bugs.length === 0 && groups.other.length === 0) {
        return `## ${version}\n\nNo changes recorded for this release.`;
    }
    const lines = [`## ${version}\n`];
    if (groups.features.length > 0) {
        lines.push('### 🚀 Features\n');
        for (const pr of groups.features) {
            lines.push(`- ${pr.title} ([#${pr.number}](${pr.url}))`);
        }
        lines.push('');
    }
    if (groups.bugs.length > 0) {
        lines.push('### 🐛 Bug Fixes\n');
        for (const pr of groups.bugs) {
            lines.push(`- ${pr.title} ([#${pr.number}](${pr.url}))`);
        }
        lines.push('');
    }
    if (groups.other.length > 0) {
        lines.push('### 🔧 Other Changes\n');
        for (const pr of groups.other) {
            lines.push(`- ${pr.title} ([#${pr.number}](${pr.url}))`);
        }
        lines.push('');
    }
    return lines.join('\n');
}
