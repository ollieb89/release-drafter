# 📦 Release Drafter

> Auto-draft GitHub releases from merged PRs. Categorises by labels or conventional commit types, auto-bumps semantic version.

[![CI](https://github.com/ollieb89/release-drafter/actions/workflows/ci.yml/badge.svg)](https://github.com/ollieb89/release-drafter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Features

- 📦 Auto-drafts release notes from merged PRs
- 🏷️ Categorises by PR labels or conventional commit types
- 🔢 Auto-bumps semver (major / minor / patch)
- 🔄 Updates existing draft instead of creating duplicates
- ⚙️ Configurable via `.github/release-drafter.yml`
- ⚡ Zero runtime deps (ncc bundled)

## Usage

```yaml
name: Release Drafter

on:
  push:
    branches: [main]
  pull_request:
    types: [closed]

jobs:
  draft:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ollieb89/release-drafter@v1
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
```

## Inputs

| Input | Description | Default |
|-------|-------------|---------|
| `token` | GitHub token | `${{ github.token }}` |
| `config-path` | Config file path | `.github/release-drafter.yml` |
| `publish` | Publish instead of draft | `false` |
| `tag-prefix` | Version tag prefix | `v` |
| `bump` | Override bump: `major` / `minor` / `patch` | auto |

## Outputs

| Output | Description |
|--------|-------------|
| `release-id` | ID of the draft release |
| `release-url` | URL of the draft release |
| `next-version` | Calculated next version |
| `release-body` | Generated release notes |

## Config

```yaml
categories:
  - title: '🚀 Features'
    labels: [feature, enhancement]
    types: [feat]
  - title: '🐛 Bug Fixes'
    labels: [bug]
    types: [fix]

template: |
  ## What's Changed
  $CHANGES
  **Full Changelog**: $COMPARE_URL

version_resolver:
  major:
    labels: [breaking]
  minor:
    types: [feat]
  patch:
    types: [fix, chore, docs]
  default: patch
```

## License

MIT © [ollieb89](https://github.com/ollieb89)
