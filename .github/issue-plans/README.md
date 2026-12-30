# Native issue trees

Open **Actions → Create native sub-issues → Run workflow** on the default branch. Keep **Apply changes** off for a read-only preview. Inspect the Actions job summary, then run with the same inputs and Apply enabled. The workflow reads the latest plan on each run. Preview again after editing it.

## Use an existing roadmap

For [Build and Run #22](https://github.com/HimanshuHD/mini-project-hub/issues/22), select **issue** and enter **22** in Parent number. Leave Plan and Child blank. No separate plan or pasted list is needed.

| Goal | Phase | Phases only | New issues on the initial snapshot |
| --- | --- | --- | --- |
| Create phase parents first | blank | yes | 3 |
| Start just phase 1 | 1 | no | 1 phase and 6 tasks |
| Expand all phases | blank | no | 3 phases and 21 tasks |

After creating phase parents, rerunning for phase 1 reuses its parent and adds only missing tasks. Phase numbers identify branches. Keep numbers stable. The workflow looks for second-level headings beginning with Phase and a number. Only unchecked Markdown tasks until the next heading are actionable. Completed tasks and their descendants, fenced examples and unrelated sections are skipped. Indent subtasks by two spaces per level.

## Add just one issue

Select **single**, enter the immediate parent number and give Child a new title or an existing number such as `#123`. Leave both phase fields and Plan empty. This works under a phase or a task. It does not change the source checklist.

## Use a versioned plan

Copy [example.md](example.md) to a new lowercase filename in this directory. Use letters, digits and hyphens. Commit it to the default branch. Select **plan**, enter its name without the extension, and leave Parent and Child empty. The first heading supplies the new root title. For an existing root use a first line like `# #22`. Keep the filename stable for generated roots. An unchecked task whose entire text is `#123` attaches that existing repository issue.

## Behavior and limits

- The workflow uses GitHub's [native sub-issue API](https://docs.github.com/en/rest/issues/sub-issues) and the repository GITHUB_TOKEN. No personal token is required. The repository must allow Actions to write issues.
- It creates issue titles and starter descriptions. It does not generate detailed specifications or synchronize checkboxes, edits, ordering or deletions. Review the input for mentions or sensitive text before applying.
- Generated descriptions include an invisible marker. Preserve it when editing. Keys use the root identity, phase number and normalized task path. Renaming a source task changes its key. Replace the source task with the existing issue number before renaming it to avoid duplicates.
- Existing issues and pull requests are distinguished. Ambiguous matches, cycles and attempts to move an issue between parents stop the run. Use a number to disambiguate an existing issue. The workflow does not reopen closed issues or move existing children.
- GitHub writes are sequential and not transactional. If a run stops, inspect the summary and retry the unchanged plan. The marker allows recovery after a successful creation followed by a failed attachment. Do not launch multiple apply runs together.
- The workflow limits each plan to 100 selected nodes including its root and eight levels including ancestors. For larger plans select one phase at a time. GitHub's own limits and permissions still apply.
- Validate changes with `node --test tests/issue-tree.test.js` and actionlint. For the first live check, preview a small branch, apply once, verify the native parent field in GitHub, then preview again and confirm reuse.
