# Simple Pull Request

A tiny GitHub Action that commits matching workflow changes to a branch and creates or updates a pull request.

## Quick start

```yaml
permissions:
  contents: write
  pull-requests: write

steps:
  - uses: actions/checkout@v6

  - run: ./update.sh

  - uses: Twint-Studio/pull-request@main
    with:
      repo_token: ${{ secrets.GITHUB_TOKEN }}
      branch: chore/automated-update
      base: main
      commit-message: Update generated files
      title: Update generated files
      body: Automated update.
      add-paths: |
        generated/**
        assets/generated.js
```

Enable "Automatically delete head branches" in the repository settings so branches are removed after pull requests merge.

## Narrowing what gets committed

```yaml
- uses: Twint-Studio/pull-request@main
  with:
    repo_token: ${{ secrets.GITHUB_TOKEN }}
    branch: chore/automated-update
    commit-message: Update generated files
    title: Update generated files
    add-paths: |
      generated/**
      !generated/tmp/**
```

Prefix a pattern with `!` to exclude it.

## Inputs

| Input | Default | What it does |
| --- | --- | --- |
| `repo_token` **(required)** | – | Usually `${{ secrets.GITHUB_TOKEN }}` |
| `branch` **(required)** | – | Branch to push; must differ from the base branch |
| `base` | current branch | Pull request base branch (falls back to the repository default branch on detached HEAD) |
| `title` **(required)** | – | Pull request title |
| `body` | `""` | Pull request body |
| `commit-message` **(required)** | – | Commit message for changed files |
| `add-paths` | all changed files | Newline-separated paths or glob patterns to include; prefix a pattern with `!` to exclude it |

Changed files include tracked, untracked, and deleted files. If no changed files match or there are no staged changes, the action exits without pushing a branch or touching a pull request.

## Outputs

`pull-request-number`, `pull-request-url`, `branch` (set only when a pull request is created or updated)

## Dev

```bash
npm install && npm run check && npm test && npm run build
```
