# ReleaseGuard for Jira Cloud

Internal submission draft. Keep distribution private until partner review and production approval.

## Listing copy

**Name** — ReleaseGuard for Jira

**Tagline** — Trace Jira blockers and see what puts your release at risk.

**Overview** — Select a fix version to see unfinished work, open blockers and the longest dependency chain. Follow links from a blocker to the issues it affects. Review the score behind each recommendation before deciding whether to ship. ReleaseGuard reads Jira as the current user and leaves release decisions to your team.

### See the critical path

Compare blocked, overdue and unfinished work. Find which sequence of tasks sets the pace for the release.

[Overview](media/overview.png) · [Detail](media/overview-detail.png)
Caption — The checkout release needs review. The highlighted chain has eight hours of estimated work remaining.

### Follow the impact of a blocker

Trace upstream and downstream work on a dependency graph. Open the issue panel to check direct blockers and count distinct downstream issues.

[Dependencies](media/dependencies.png) · [Detail](media/dependencies-detail.png)
Caption — Two branches converge on one approval. Each downstream issue counts once, even when several paths reach it.

### Explain a release decision

Inspect the points assigned to each risk factor. Follow issue links to investigate unfinished prerequisites, overdue work and cycles.

[Risk](media/risk.png) · [Detail](media/risk-detail.png)
Caption — Three blocked issues contribute 15 points and four unfinished issues contribute another 15.

**Additional media** — [Issue impact](media/impact.png) · [Compact panel](media/impact-detail.png). A single issue shows its direct dependencies and the number of visible downstream issues.

**Release summary** — Trace release dependencies, review risk factors and inspect issue impact.

**Release notes** — Includes a Jira project page and issue panel. Analysis covers up to 500 visible issues per version. Missing permissions can hide links. The score is advisory. A cycle prevents a time estimate. See the guide for supported links and priorities.

## Submission controls

- [x] Prepare [144 px icon](media/icon.png), three 1840 × 900 screenshots and 580 × 330 details using synthetic local data. Confirm branding rights and current form previews before upload.
- [x] Prepare [customer guide](guide.md), [security and privacy answers](security-review.md) and [privacy notice draft](privacy-draft.md).
- [ ] Check name availability, trademarks, icon and partner branding. If a banner is needed, include the approved partner name and follow the current template.
- [ ] Complete partner identity, address, tax, payout and agreement review. Register a developer community contact and a monitored security contact on ecosystem.atlassian.net.
- [ ] Confirm one Paid via Atlassian edition, trial settings and annual and monthly tiers. The earlier USD 0.99/user/month suggestion is unapproved. Do not advertise it.
- [ ] Publish reviewed HTTPS links for privacy, terms, documentation, support and security reporting. Confirm the legal operator, support hours, response targets and data handling commitments.
- [ ] Resolve security review items, record two-user and trial tests, confirm real inactive UI and recheck both surfaces on the final build.
- [ ] Obtain explicit production authorization, record the release commit and production version, link that version, complete the Privacy & Security tab and obtain approval before submission. Keep purchase links disabled until the listing is verified.

## Reviewer walkthrough

On an authorized evaluation site, create four Medium tasks with one fix version and no due dates. Set remaining estimates to 2, 3, 5 and 1 hours. Link the first to both middle tasks with Blocks, then both middle tasks to the last. Keep all four open. Expect REVIEW at 30, three blocked, eight hours via the third task and three downstream on the first. Add a final-to-first Blocks link in this disposable fixture. Expect NO-GO and no duration. Remove that link. Confirm Jira fields have not been changed by the app.

[Listing creation](https://developer.atlassian.com/platform/marketplace/creating-a-marketplace-listing/) · [Asset specifications](https://developer.atlassian.com/platform/marketplace/building-your-presence-on-marketplace/) · [Approval guidelines](https://developer.atlassian.com/platform/marketplace/app-approval-guidelines/)
