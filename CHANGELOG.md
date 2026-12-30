# Changelog

## Unreleased

- Route Hub admission through the shared runtime contract with explicit admission intent; preserve existing staged checkout behavior.

- Reuse the standalone source capability analyzer for Hub metadata suggestions without changing publishing runtime or admission checks.

- Organize Build and Run as a standalone Vue micro-frontend with focused components and state, and expose its own npm commands through the Hub package.

- Build and test the Required Build and Run application independently from its own exported source and lockfile during Pages generation. Preserve existing routes and consumer builds during the on-demand transition.

- Document the approved independent Hub/Build and Run architecture and on-demand consumer execution roadmap. No deployment behavior changes in this documentation update.

- Create native sub-issues from a single `ISSUES.md` per project with stable IDs. Build and Run includes three phases and 21 tasks under #22.

- Preview and create native GitHub issue hierarchies from an existing roadmap, one child or a saved plan.

- Open Build and Run on a dedicated page while keeping the Hub add form separate.
- Start Add Project with a full-width drop zone. Suggest metadata from uploaded HTML and package details and detect the runtime automatically.
- Show metadata before upload in the Hub dialog, preserve manual edits and support optional JSON app configuration.
- Send a freshly tested source ZIP from Build and Run to the Hub’s Add Project dialog without another upload.
- Open Add Project in the Hub and reuse Build and Run checks for external folders and ZIPs before checkout.
- Show searchable project tags and require project tests before admission and Pages publication.

- List Build and Run through the same manifest and download flow as other projects.

- Discover repository projects from project.json on local startup and during Pages builds. Preserve existing sample URLs and separate uploaded ZIPs.
- Add Nearby to the shared catalog with browser pairing and optional local device discovery.
