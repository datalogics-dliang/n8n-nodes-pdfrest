---
name: sync-pdfrest-openapi
description: Compare this repository's pdfRest operations with the current OpenAPI specification, implement API discrepancies in reviewable commits, update the reviewed version marker, and add straightforward CI workflow coverage. Use for a requested pdfRest API spec sync; do not use for an unrelated node edit.
---

# Sync pdfRest OpenAPI

Use this skill from the `n8n-nodes-pdfrest` repository root. Read `AGENTS.md` first; its node, CI, workflow-definition, and release rules apply throughout. The live specification at `https://api.pdfrest.com/pdfrest_openapi.json` is the API contract. Use the pdfRest documentation MCP for supporting explanations when useful. Do not add a duplicate contract matrix or choose a spec URL through an environment variable.

## Compare the current API

1. Read `.pdfrest-openapi-version`, inspect the worktree, and fetch the current specification. Record its `info.version` and review the actual schema even when the version marker already matches; the marker records a review baseline, not completeness.
2. Inventory the repository's operation descriptors, shared input/output helpers, and existing contract tests. Compare supported routes and methods, input branches, required and optional fields, response behavior, and relevant enum/default changes with the specification. Distinguish an API discrepancy from an intentional UI wording or layout choice. Check that a proposed operation does not duplicate an existing n8n node.
3. Make a concrete list of discrepancies and the affected operations. Use the fetched specification for each implementation decision; do not infer request fields from another operation or from a test workflow.

## Implement and commit

- Reconcile each API feature or coherent group of related fields with the spec. Follow the repository's declarative node conventions, use n8n HTTP helpers, and add no external runtime dependencies. Keep credentials, operation registration, tests, and relevant documentation synchronized.
- For conditional fields inside a collection, verify both saved parameter
  loading and request routing. n8n resolves sibling conditions relative to
  the collection when loading parameters, while its declarative router
  checks visibility against the node's root parameters. Keep sibling
  conditions relative for the editor. If the router skips a sibling-dependent
  field, send it from the controlling field or operation's `preSend` hook
  using the full parameter path. Use a leading slash when the controller
  lives at the node root.
- For these conditional fields, extend the
  [pinned n8n routing check](../../../test/scripts/verify-n8n-routing.mjs).
  Load saved parameters and assert that the request contains the configured
  value in the active mode and omits it in inactive modes.
- Keep `README.md` at overview level. Mention new tools briefly in the existing
  Operations bullets where useful. Put field details and usage examples in
  node help or link to the official pdfRest documentation from the relevant
  field. Add a dedicated README section for a tool only when requested.
- Review new plain string fields, including fields inherited from shared
  factories, for places where an example clarifies the expected input.
  Use the field's `placeholder` for a short example that fits the supported
  format, such as a page range or a filename stem. Keep functional defaults
  as specified and use a description or hint for essential instructions.
- Use the OpenAPI example as the default for a new JSON field, subject to
  the Selections exception below. Follow schema references to find the
  example, preserve its values, and format it as multiline JSON with
  two-space indentation, such as `JSON.stringify(example, null, 2)`. If the
  specification has no example, report the gap.
- Add a documentation notice immediately after each new required JSON field
  and give it the same visibility conditions as the field. The default
  notice format uses the field's display name followed by
  `documentation:`. Use **Learn how to build the object here.** as the link text.
  For a JSON field inside Optional Fields, put the link in the field's hint.
- When a new tool accepts selections from Search PDF or AI Search PDF, use
  the shared selection field factory. Accept both the upstream `matches`
  array and an object with a `matches` array, and wrap a bare array before
  sending it to pdfRest. When the node can use the matches directly, prefill
  Selections in **Use Existing Matches** mode with `={{ $json.matches }}` in
  the descriptor. Keep the notice short. Tell users to connect Search PDF
  or AI Search PDF and use the same PDF they searched. If matches need an
  additional value, consider a node field that supplies a default for each
  match, as in Replace PDF Text. Preserve values users supply per match,
  including an explicit empty string where the API gives it meaning. Explain
  per-match overrides in the notice. End the notice with the
  **Learn how to build the object here.** link inline. Test both input shapes and
  verify that the prefill resolves from incoming matches and preserves
  saved selections.
- Use any supplied field-to-URL mapping exactly. For unmapped fields, prefer
  verified field documentation, followed by the official endpoint reference
  or tool page that covers the parameter. Test the default formatting,
  notice wording, link destination, and placement. In the handoff, list
  each added or changed link by tool, field, and destination for human
  review. Flag links that use an endpoint or tool page and fields for which
  no applicable documentation was found.
- Commit each new endpoint or independently reviewable behavior as a separate, human-understandable change with its tests. Group tightly coupled fields when splitting would leave an incoherent intermediate state. Before every commit, inspect the staged file list and staged diff and follow the repository's commit-message rules.
- Run build, lint, and unit/API-contract tests. Keep quota-consuming live API checks separate from static validation. Report any live checks that could not be run.
- After all identified API discrepancies are implemented, update root `.pdfrest-openapi-version` to the fetched `info.version` and commit the changed review baseline. If an API discrepancy remains unimplemented, leave the marker unchanged and report the blocker. A deferred CI test branch alone does not block the version update; describe that coverage gap explicitly.
- Finish each completed implementation sync with a separate development version
  bump commit for `package.json` and `package-lock.json`. Choose the bump
  using the [versioning policy](../../../docs/ci.md#versioning-policy) and run
  `npm version <next-version> --no-git-tag-version --ignore-scripts`.
  Verify that the manifest, lockfile, and lockfile root package agree.
  GitHub Release tags determine the published version.

## CI workflow coverage

For a newly implemented endpoint, consider both `test/workflows/test-all-endpoints-json-upload.json` and `test/workflows/test-all-endpoints-multipart-upload.json`. Add coverage only when the endpoint can use an existing input already available in that workflow and needs one pdfRest operation plus the workflow's ordinary error/result bookkeeping. Preserve each workflow's completion barrier and error aggregation pattern.

Defer a workflow addition that needs a new prerequisite API call, a multi-operation chain, a new disk read, or other substantial setup. In particular, the JSON upload workflow must have **no** Read/Write Files from Disk nodes. Do not force parity between the two workflows: an endpoint may be covered in one and deferred in the other. Keep any applicable simple coverage and report each deferred branch with its concrete reason.

When editing an n8n workflow definition, use serialized node parameter names and option values from the descriptor. Set each applicable Input Source selector explicitly, including role-specific selectors: use `inputType: "inputFile"` with the correct binary field when a read node supplies the primary file, or `inputType: "resourceId"` with `resourceId` when an upstream API result supplies its ID. Use the descriptor's serialized names for secondary files. Do not rely on editor defaults, and do not add an upload step when the operation accepts the binary file directly. Check the actual upstream output, connections, error path, and completion input; add a focused fixture test for that source choice and route.

Preserve existing node IDs and credential references. Keep per-operation
coverage and fixture details in the workflow definitions and tests. Update
`docs/ci.md` only when contributors need different instructions to configure,
run, troubleshoot, or release through CI.

Verify exact allowed top-level keys and render the workflow with the integration renderer. If API-response metadata needs cleanup, use `sanitize-n8n-workflow-export`. Do not treat the published-package scan as a test of these unpublished changes.

## Focused workflow for manual review

When a batch OpenAPI sync updates the all-endpoint CI workflow definitions,
also commit a separate n8n workflow definition for manual testing under
`test/workflows/`. Use `pdfrest-<previous>-to-<current>-<short-topic>.json`.
Use the pre-sync `.pdfrest-openapi-version` and the reviewed OpenAPI
`info.version` for the two versions.

Extract the branches that exercise the new or changed behavior. Keep the
manual trigger, sample inputs, and upstream nodes those branches need to run.
Reuse configured sample values and keep related steps connected. Leave out
unrelated operations and CI-only result collectors, diagnostics, and Merge
barriers. Let operation errors surface in the editor.

Prioritize the JSON upload flow. Use an uploaded resource ID for each branch
that can exercise the new behavior that way. Add a multipart upload branch
only when it is the sole way to test the new behavior manually, such as a
feature that specifically requires a file upload.

Check the workflow definition against the allowed top-level keys and verify
that its connections and expressions resolve within the extracted workflow.
In the reviewer handoff, link the focused file and note any sample files or
credential setup it needs.

Finish with the reviewed spec version, package development version, implemented features, ordered commits, validation results, and any deferred CI branches or unresolved API discrepancies.
