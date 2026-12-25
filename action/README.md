# The GitHub Action

It runs Akshar on a pull request, compares the result with the last run of the branch that the pull
request goes to, and writes what changed into one comment. The report is an artifact of the workflow.
The check fails only when a finding is new, not accepted, and serious or worse.

**It cannot be used outside this repository yet**, because `akshar-cli` is not on npm. In this
repository [CI](../.github/workflows/ci.yml) runs it on the demo shop: once without the planted bugs,
where it has to pass, and once with them, where it has to fail.

## A workflow

```yaml
name: Akshar
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  pull-requests: write

jobs:
  akshar:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci && npm run build
      - uses: Lazypilottt/akshar/action@v1.0.0
        with:
          config: akshar.config.ts
          fail-on: serious
```

Install Akshar in your project first, with `npm install --save-dev akshar-cli`. The action starts the
version that your lock file names, and never downloads another one.

Keep the part with `push`. Each run on `main` is saved, and later pull requests are compared with it.
The first run has nothing to compare with, so everything it finds counts as new. Accept what is there
once, and commit the file that this writes:

```bash
npx akshar baseline accept --all --reason "Was there before Akshar"
```

GitHub deletes saved runs that nobody used for seven days. If your project rests longer than that, let
the workflow run once a week with `schedule` as well.

## Settings

| Name                | What it does                                                     | Without it              |
| ------------------- | ---------------------------------------------------------------- | ----------------------- |
| `config`            | The config file                                                  | `akshar.config.ts`      |
| `fail-on`           | `critical`, `serious`, `minor`, or `never`                       | `serious`               |
| `args`              | More options for `akshar run`, such as `--languages hi,ta`       | none                    |
| `command`           | How to start Akshar, for example `pnpm akshar`                   | `npx --no akshar`       |
| `browsers`          | Browsers to install, separated by spaces, or empty               | `chromium`              |
| `working-directory` | Folder in which the command runs                                 | `.`                     |
| `artifact-name`     | Name of the report. Needed when one workflow checks several apps | `akshar-report`         |
| `comment`           | Whether to write on the pull request                             | `true`                  |
| `earlier-run`       | Folder of a run to compare with, in place of the saved one       | the saved one           |
| `pages-branch`      | Branch of GitHub Pages, to read the report online                | none                    |
| `pages-url`         | Address of the site, when it has its own domain                  | `<owner>.github.io/...` |
| `github-token`      | Writes the comment and the pages                                 | the token of the job    |

The next steps can use the outputs `report`, `run` and `new`.

## Pictures in the comment

GitHub shows only pictures that have an address. With `pages-branch: gh-pages` and the permission
`contents: write`, the report goes to the folder `akshar/pr-<number>` of that branch. The comment then
links to it and shows the first five new findings as pictures. Everybody who can see your site can see
these reports. Every run adds its pictures to the branch, and nothing removes old folders, so the
branch grows.

## Pull requests from forks

They may read, but not write. The action then warns that it could not comment. The summary still
stands on the page of the workflow, and the check passes or fails as usual. Do not change the workflow
to `pull_request_target`, because it would run code from the fork with your permissions.
