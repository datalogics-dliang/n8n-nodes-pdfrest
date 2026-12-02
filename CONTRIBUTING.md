# Contributing to @pdfrest/n8n-nodes-pdfrest

Thank you for helping improve the pdfRest community node for n8n. By
participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Scope

This package is limited to the pdfRest service. Keep the implementation aligned
with n8n community-node guidance and the externally versioned
[pdfRest OpenAPI specification](https://api.pdfrest.com/pdfrest_openapi.json).
Do not add integrations for other services or external runtime dependencies.

The public node display name is `pdfRest API Toolkit`.

## Development Setup

Use Node.js 24.19.0 for development. The published package also has a Node.js
22.22.0 compatibility check in CI.

```bash
nvm use
npm install
npm run dev
```

Open [localhost:5678](http://localhost:5678) when n8n reports that the editor
is ready. Create a local owner and look for **pdfRest API Toolkit** in the
node picker. The launcher uses `.n8n-version` for the exact n8n release,
starts the scaffold watcher, and stops both processes with Ctrl+C.

Local n8n state lives in `~/.n8n-node-cli/`. Set `N8N_USER_FOLDER` to use
another development profile. Back up an existing profile before opening it
with a newer n8n version, which may migrate its SQLite database. The first
launch may take a few minutes while npm installs the pinned server. Startup
and SQLite errors appear in the terminal. The launcher prints the path to
the separate TypeScript watcher log.

The live integration harness uses the same n8n pin and reads the CLI version
from `.n8n-cli-version`.

### Run n8n in a Separate Terminal

Use two terminals when you want the TypeScript watcher and n8n server logs
side by side. Run both commands from the repository root with Node.js 24.19.0
and dependencies installed. Use the same absolute `N8N_USER_FOLDER` in both
terminals if you override the default profile.

In the first terminal, start the scaffold watcher and wait for its first
successful build:

```bash
export N8N_USER_FOLDER="${N8N_USER_FOLDER:-$HOME/.n8n-node-cli}"
mkdir -p "$N8N_USER_FOLDER"
npm exec -- n8n-node dev --external-n8n --custom-user-folder "$N8N_USER_FOLDER"
```

In the second terminal, start the pinned n8n server:

```bash
export N8N_USER_FOLDER="${N8N_USER_FOLDER:-$HOME/.n8n-node-cli}"
N8N_DEV_RELOAD=true N8N_HOST=localhost N8N_LISTEN_ADDRESS=127.0.0.1 \
  npm exec --yes --package="n8n@$(cat .n8n-version)" -- n8n start
```

Open [localhost:5678](http://localhost:5678) and use Ctrl+C in each terminal
to stop its process.

## API Review Baseline

The root `.pdfrest-openapi-version` file records the pdfRest OpenAPI revision
used as the reference for reviewing node operations and request fields. Read
`info.version` from the [published specification](https://api.pdfrest.com/pdfrest_openapi.json)
when reviewing API changes, and update this file in the same pull request that
reviews a newer revision. This is a review baseline, not a claim that the node
implements every endpoint or option in that revision. Describe any remaining
gaps in the pull request.

For manual review of a batch API sync, look in [`test/workflows/`](test/workflows/)
for a file named `pdfrest-<previous>-to-<current>-<short-topic>.json`. Import
it into the local n8n editor with **Import from File**, select your pdfRest API
credential, and run the branches you want to check. The version range refers
to the pdfRest OpenAPI revisions covered by the sync.

## Implementation Expectations

- Prefer n8n's declarative node style when it supports the operation.
- Use n8n's built-in HTTP helpers. Do not add `axios`, `node-fetch`,
  `form-data`, or another runtime HTTP or multipart dependency.
- Do not read environment variables or the local file system from node or
  credential code.
- Keep credentials, node registrations, package metadata, tests, and
  documentation synchronized.
- Preserve the established pdfRest product language and parameter layout.
- Keep the operation-only node layout. All pdfRest operations belong in one
  searchable Operation selector rather than separate Resource menus.
- Add Vitest coverage for helpers, operation descriptors, and request shaping.
- Keep quota-consuming live checks separate from unit and contract tests.

The detailed implementation and UI invariants are recorded in
[AGENTS.md](AGENTS.md). They apply to human-authored and agent-assisted changes.

## Validation

Run the static validation suite before opening a pull request:

```bash
npm run lint
npm run build
npm test
```

The lint command must complete without warnings or errors.

Live integration tests require the dedicated pdfRest test account and consume
API quota:

```bash
PDFREST_API_KEY='<dedicated-test-key>' npm run test:integration:live
```

Do not use a personal API key. The harness creates isolated n8n state and
temporary credentials, workflows, fixtures, and signing material. See the
[CI and release runbook](docs/ci.md) for optional URL and base-URL variables.

The community package scan is a post-publication release check, not a PR
validation gate. It scans the package available in npm and cannot validate
unpublished changes. After GitHub Actions publishes a release, require a passing
scan of that exact version before declaring it ready for n8n verification. See
the [CI and release runbook](docs/ci.md) for the pinned command.

## Workflow Fixtures

Workflow JSON under `test/workflows/` must remain valid input for strict
`n8n-cli workflow update` requests. Preserve node IDs, parameters, credentials,
and connections while removing API response metadata.

After editing a workflow file:

1. Run the repository's `sanitize-n8n-workflow-export` skill or its checker.
2. Confirm the top-level keys with `jq 'keys'`.
3. Render a temporary copy rather than committing machine-specific credential
   IDs, absolute paths, generated certificates, or secrets.
4. Preserve the completion and error-aggregation barrier described in
   [AGENTS.md](AGENTS.md).

Committed test PDFs and images are stable fixtures. Do not rewrite them as an
incidental part of another change. Generated PFX and password files must never
be committed.

## Pull Requests and Commits

Keep commits small enough to review independently. A useful commit should
represent one coherent outcome, include its tests or documentation, and leave
the repository in a valid state.

Authorized maintainers may work in personal forks, but the pull request that
is intended to merge must originate from a temporary branch in this repository.
Push the local commit ready for review directly to that branch, then open a
pull request to `develop`. Do not continuously mirror work in progress from a
personal fork.
See the [CI and release runbook](docs/ci.md#maintainer-development-flow) for
the trust rationale and exact flow.

Pull requests from forks may receive static checks, but never receive the
pdfRest credential or live-test access. A maintainer reviews accepted changes
and applies them through the maintainer flow when they are ready for live
validation.
Public visibility permits cloning, forking, and fork pull requests; it does not
grant permission to create or push branches in `pdfrest/n8n-nodes-pdfrest`.

Use lowercase, kebab-case `<jira-key>-<summary>` names for all temporary
repository branches. For example, use `pdfcloud-6122-n8n-node`. Omit the Jira
key when no work item exists. Branch names are public repository metadata, so
never put credentials, customer data, or other confidential information in them.
Temporary branches normally do not need branch protection. Protect
long-lived integration and release branches and use the `pdfrest-live`
environment approval as the credential gate. Only repository collaborators with
write access can create or update upstream temporary branches.

Pull requests should explain the motivation, behavior changes, validation,
risks, and follow-up work. Call out changes that consume more pdfRest quota,
alter workflow fixtures, affect credentials, or change release behavior.

Preserve unrelated worktree changes and do not commit generated `dist` output.

## Releases

Never publish from a developer machine. Stable releases are performed only by
GitHub Actions with npm provenance after static and live gates pass. Do not add
a personal-token fallback.

Feature and fix pull requests do not change the package version. After merging
reviewed changes and passing CI, publish a stable GitHub Release tagged
`vMAJOR.MINOR.PATCH` at the intended commit. The workflow derives the version
from the tag and updates `package.json` and `package-lock.json` only in temporary
release checkouts. A version-bump PR is not required; source manifests retain
their development version. Pushing a tag alone does not publish to npm.
See the [versioning policy](docs/ci.md#versioning-policy) for choosing versions.

Release ownership, npm trusted publishing, environment setup, and tag
conventions are documented in the [CI and release runbook](docs/ci.md).
