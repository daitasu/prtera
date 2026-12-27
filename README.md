<div align="center">
  <img src="assets/logo.svg" alt="prtera logo" width="120">
  <h1>prtera</h1>
  <p><b>Every open pull request that involves you, across all your orgs, in one terminal view.</b></p>
  <p>English | <a href="docs/README.ja.md">日本語</a></p>
  <p>
    <img src="https://img.shields.io/badge/TypeScript-7.1-3178C6?style=for-the-badge&logoColor=white&logo=typescript" alt="TypeScript">
    <img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logoColor=61DAFB&logo=react" alt="React">
    <img src="https://img.shields.io/badge/Ink-8-39C5CF?style=for-the-badge&logoColor=white&logo=gnometerminal" alt="Ink">
    <img src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022-5FA04E?style=for-the-badge&logoColor=white&logo=nodedotjs" alt="Node.js">
    <img src="https://img.shields.io/badge/GitHub%20CLI-181717?style=for-the-badge&logoColor=white&logo=github" alt="GitHub CLI">
    <img src="https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logoColor=white&logo=pnpm" alt="pnpm">
  </p>
  <img src="assets/screenshot.svg" alt="prtera showing the Review requests list" width="888">
  <p><sub>Sample screen rendered with made-up data.</sub></p>
</div>

The name combines "PR" and "ptera", short for pteranodon.

## Lists

prtera splits your pull requests into three lists, named after the tabs on GitHub's Pull requests page.

| List | Pull requests it shows |
| --- | --- |
| `Review requests` | PRs you were asked to review, and PRs you have reviewed. The latter are marked `Reviewed`. |
| `Created` | PRs you opened. |
| `Mentioned` | PRs where someone other than you mentioned you in the description, a comment, or a review. Bot comments are ignored, but descriptions written by bots count. |

Each row has these columns.

| Column | Content |
| --- | --- |
| `Status` | `Review requested` / `Changes requested` / `Approved` / `Open` / `Draft` follow GitHub's wording. `Bot only` means GitHub's review decision is neither an approval nor a change request, and the only reviewers, requested or already reviewed, are bots. `Open` covers the rest: either GitHub returned no review decision (for example, because the repository has no required reviews), or a review is required but no person or team is currently requested. |
| `PR` | `owner/repo#number`. |
| `Created`, `Updated` | Time elapsed since the PR was created and last updated. Updates include bot comments. |

Rows are sorted by most recently updated.

## Install

You need an authenticated [gh](https://cli.github.com/) and Node.js 22 or later.

```sh
npx prtera         # run without installing
npm i -g prtera    # or install the command
```

If you switch Node versions with a tool such as asdf, `npm i -g` installs the command only into the currently selected version, and it will not start in directories that use another one. Add `--prefix ~/.local` to install it to `~/.local/bin/prtera` instead.

## Usage

```sh
prtera               # all orgs and your personal repositories
prtera --org <org>   # only that org
prtera --org me      # only your personal repositories (<you>/xxx)
```

## Keys

| Key | Action |
| --- | --- |
| `Tab` | Switch lists (filters are cleared) |
| `↑` `↓` / `j` `k` | Move |
| `/` | Filter by author (`Enter` to apply, `Esc` to clear) |
| `s` | Cycle through statuses |
| `Enter` | Open the selected PR in the browser |
| `r` | Fetch the latest data |
| `q` / `Ctrl+C` | Quit |

## Limitations

- prtera does not refresh on its own. Press `r` to fetch again.
- Mentions are searched in the latest 50 comments and 30 reviews.
- A misspelled org name is not an error. prtera shows 0 pull requests.

## Development

```sh
pnpm install
pnpm start --org <org>
pnpm typecheck
pnpm test
```

## License

[MIT](LICENSE)
