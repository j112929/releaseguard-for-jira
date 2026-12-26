# ReleaseGuard security and privacy review

Engineering self-assessment for Jira Cloud on Forge, development only. This is not Atlassian approval, certification, a penetration test or legal advice.

## Proposed Privacy & Security responses

| Topic | Evidence and qualification |
| --- | --- |
| Authentication | Forge resolver calls use the runtime context and Jira asUser. No Basic authentication, customer API tokens or external OAuth clients in application code. License state comes from the backend. |
| Permissions | The single classic scope read:jira-work covers version listing, site time, issue links and enhanced JQL search. The search POST reads issues. No writes, web triggers, remotes, Rovo or custom servers. See manifest.yml and src/index.ts. |
| Authorization and isolation | Numeric IDs, strict version payload, server-supplied project and issue context, project version membership checks and fixed JQL templates. No shared results cache. Jira enforces visibility. Per-call scope and queues are local to the request. |
| Customer data | See [data inventory](privacy-draft.md). Summaries can contain personal data. No app-managed persistent storage, remote processors, analytics or exports. Forge platform logs and any support correspondence require separate retention review. Do not promise a residency region or deletion deadline. |
| Frontend | React renders issue text as text. Issue navigation encodes keys. No raw HTML injection or external script permission. The unsafe-inline exception applies only to styles for graph layout. Assets ship with the app. |
| Logging | src/index.ts emits structured warnings containing code, duration and a random reference only. No raw request, customer content or license details in these warnings. No app success log is expected. Check platform-level diagnostics separately. |
| Hosting | Forge provides infrastructure and transport controls. Confirm the published version's eligibility before using program badges. No independent SOC, ISO, bug bounty or Cloud Fortified claim. |

## Evidence and release gates

- Run npm ci, npm run setup:forge, npm run verify, npm run audit:all and npm run forge -- lint from the reviewed lockfiles. Confirm the development install with npm run smoke:dev and the approved JIRA_SITE. Review scope changes manually.
- Fixed the runtime dependency finding by overriding prosemirror-view to 1.42.3. Recheck the override when upgrading @forge/bridge. Runtime npm audit returned zero known findings. ESLint was updated to 10.17.0.
- **Forge tooling.** The npm shrinkwrap for CLI 16.2.0 previously accounted for 23 affected entries including parents (1 critical, 13 high, 8 moderate, 1 low). A clean npm install restored vulnerable versions. The CLI now uses a separate frozen pnpm resolution under tools/forge. The application still uses npm. Audit both trees with npm run audit:all after every lockfile change. The candidate returned zero known advisories across both trees, including cross-spawn, css-what, diff, domutils, http-cache-semantics, minimatch, semver, terser, websocket-driver and the newly resolved sockjs dependency uuid.
- Review overrides with every CLI upgrade. TypeScript 5 preserves Forge lint's configuration API. css-select 7 supports the patched DOM adapter. Setup checks these interfaces and SockJS startup. Recheck authenticated lint, packaging and development deployment independently. Local tunneling and Windows execution require separate validation if used. Keep credentials out of untrusted builds.
- Marketplace cloud security requirement 11 prohibits known high and critical dependency vulnerabilities. These audits identify no outstanding dependency blocker under that requirement. They do not establish approval or replace platform scans and the other gates below.
- Pattern checks of tracked sources found no matching private keys or common token formats. This is limited coverage. Verify history and operator access independently. Review third-party notices, including Forge LICENSE.txt and Atlassian Developer Terms.
- Tests cover missing, conflicting, legacy and current license flags, access denial, incomplete responses, rate limits, cycles and the 500-issue boundary. Anonymous Jira access was denied in earlier testing. Two authenticated users with different permissions and cross-site isolation still need live validation.
- Previous development evidence includes active screenshots, inactive license readback and simulated inactive screens. Repeat successful and denied views on the candidate version and test a real trial. Keep the main test installation active.

## Incident and vulnerability response

Before listing, designate a monitored security email with an ecosystem.atlassian.net account, confirm AMS access and assign a primary responder and backup. Triage incoming reports privately, record impact, severity and deadlines under the current bug fix policy, contain exposure, notify Atlassian via ECOHELP for security incidents and track required customer notices. Preserve minimal redacted evidence. Verify fixes in development, obtain release approval and record remediation on the original ticket.

[Cloud security requirements](https://developer.atlassian.com/platform/marketplace/security-requirements/) · [Privacy & Security tab](https://developer.atlassian.com/platform/marketplace/security-privacy-tab/) · [Forge license fields](https://developer.atlassian.com/platform/forge/runtime-reference/app-context-api/)
