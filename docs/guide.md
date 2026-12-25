# ReleaseGuard user guide

Ask a Jira Cloud administrator to install ReleaseGuard and review the read:jira-work permission. The app needs a valid license. Each user needs Jira access to the project and issues they want to inspect. Issue linking must be enabled. ReleaseGuard reads data without editing issues, transitions or releases.

1. In Jira, create or choose a project version and assign issues through Fix versions. Use the Blocks link type. Set remaining estimates if you need durations.
2. Open ReleaseGuard in project navigation and select that version. Refresh after changes. Overview reports the site date, due-date coverage and one longest chain of open work. Tied chains may share the same duration. Without complete estimates, the path uses task count.
3. Open Dependencies. Arrows point from a blocker to its dependent. Select a node or Trace to inspect the chain. Use the issue table for links and counts.
4. Open Release Risk. The Blocked row lists affected issues. Check their upstream prerequisites in Dependencies. An open P0 or a detected open cycle forces NO-GO. Otherwise incomplete coverage takes precedence over score bands. GO starts at 0, REVIEW at 25, HOLD at 50 and NO-GO at 75. Scores are advisory, not failure probabilities.
5. From an issue, choose ReleaseGuard in the issue actions or Apps menu. Blocked by and Blocks show direct links. Visible downstream counts distinct reachable issues excluding the current one and may extend beyond the version.

## Troubleshooting

- A missing version can mean insufficient visibility or no versions. Ask the project owner to check both.
- Narrow versions exceeding 500 visible issues. The panel stops counting above 500 visited issues including the starting issue. Hidden issues may be absent without warning.
- Highest and P0 map to P0. High and P1 map to P1. Medium, Low, Lowest and P2–P4 map to Normal. Unknown priorities can cause incomplete coverage. Missing due dates add no overdue points.
- If access fails, check Jira permissions and user consent. For a license prompt, ask an administrator to verify the subscription. For throttling, wait and retry.
- When reporting a problem, include the screen, approximate UTC time and sanitized error text. Omit tokens, issue summaries, email addresses and customer identifiers. Use the support channel on the approved listing.
