# Mini Project Hub

## Before every change

Apply this workflow to the Hub and every project under `projects/`, including features, fixes, refactors, configuration, tests and documentation.

1. Search open and closed GitHub issues before implementation or file edits. Reuse a relevant issue. If none covers the work, create one first.
2. Record the scope and a checklist of testable acceptance criteria in the issue. Update it when the agreed scope changes.
3. Implement the tracked change and run relevant checks. Mark only verified items complete. Note any blockers, untested behavior and remaining work.
4. Link the issue in the pull request. Describe the change, verification results and outstanding items. Use a non-closing reference when any follow-up or post-merge verification remains.
5. Before merging, check that the issue, pull request and actual diff reflect the latest agreed scope. Update them if the discussion changed the workflow or requirements.
6. After merge, verify the result on the target branch and reconcile the issue checklist against the acceptance criteria. Record the merged PR and verification evidence. Keep the issue open while any required work remains. Close it only once all criteria are met.

## Branches and commits

Use a focused branch from the current target, named `<type>/<issue>-<short-name>`. Use feat, fix, docs, test, refactor, ci or chore. Write commits as `type(scope): imperative summary (#issue)`. Example: `feat(catalog): discover project manifests (#4)`. Keep unrelated work separate.

## Verification and definition of done

- For code changes run `npm ci`, `npm test` and `npm run build` with the supported Node version. Run `npm run build:pages` for catalog, public UI, asset, export or deployment changes. Run affected project tests too. For docs-only changes verify the rendered structure, paths and links.
- Check changed user flows, errors and relevant mobile layouts. Record commands, outcomes and any unavailable checks. Resolve failures before marking their criteria complete.
- Before review, ensure scope, tests, docs and any release notes match. Use the PR template. After merge, check target files and applicable CI. For published changes verify deployment status, the live page under its repository prefix and affected downloads. Document failures and keep unresolved work open.

## Standalone projects and releases

Keep each app under `projects/<folder>/` with its own metadata, assets, runtime requirements, start/build instructions, tests and dependencies including lockfiles where applicable. Avoid required Hub imports. Exclude credentials, local state and dependency caches. Distinguish source ZIPs from built downloads. Extract and run exports outside the repository before release.

Version the Hub and each app independently using SemVer. Track user-facing changes in the affected component's CHANGELOG.md under Unreleased. At release, group entries under the version and date, note migrations and align package, metadata and lockfile versions where present. Use major for breaking changes, minor for compatible features and patch for fixes.
