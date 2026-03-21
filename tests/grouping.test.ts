import { groupPRs, renderReleaseNotes, PR } from '../src/grouping';

const featurePR: PR = { number: 1, title: 'Add dark mode', labels: ['enhancement'], url: 'https://github.com/owner/repo/pull/1' };
const bugPR: PR = { number: 2, title: 'Fix login crash', labels: ['bug'], url: 'https://github.com/owner/repo/pull/2' };
const otherPR: PR = { number: 3, title: 'Update deps', labels: ['chore'], url: 'https://github.com/owner/repo/pull/3' };

describe('groupPRs', () => {
  test('groups feature PRs by enhancement label', () => {
    const groups = groupPRs([featurePR]);
    expect(groups.features).toContain(featurePR);
    expect(groups.bugs).toHaveLength(0);
    expect(groups.other).toHaveLength(0);
  });

  test('groups bug PRs by bug label', () => {
    const groups = groupPRs([bugPR]);
    expect(groups.bugs).toContain(bugPR);
  });

  test('groups unlabelled PRs as other', () => {
    const groups = groupPRs([otherPR]);
    expect(groups.other).toContain(otherPR);
  });

  test('stable ordering within sections', () => {
    const pr2: PR = { number: 4, title: 'Second feature', labels: ['feature'], url: '' };
    const groups = groupPRs([featurePR, pr2]);
    expect(groups.features[0]).toBe(featurePR);
    expect(groups.features[1]).toBe(pr2);
  });
});

describe('renderReleaseNotes', () => {
  test('renders sections for each group', () => {
    const groups = groupPRs([featurePR, bugPR]);
    const notes = renderReleaseNotes(groups, 'v1.0.0');
    expect(notes).toContain('🚀 Features');
    expect(notes).toContain('🐛 Bug Fixes');
    expect(notes).toContain('Add dark mode');
    expect(notes).toContain('Fix login crash');
  });

  test('empty state returns sensible placeholder', () => {
    const notes = renderReleaseNotes({ features: [], bugs: [], other: [] }, 'v1.0.0');
    expect(notes).toContain('No changes recorded');
  });
});
