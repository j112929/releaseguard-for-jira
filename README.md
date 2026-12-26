# ReleaseGuard for Jira Cloud

ReleaseGuard gives release owners an advisory decision for a Jira fix version and shows the dependencies behind it. Open **ReleaseGuard** in the project sidebar, select a version, then use **Refresh** to recompute the report. Open the ReleaseGuard issue panel to inspect direct links and visible downstream impact. The app never changes Jira or blocks a release.

## Local installation

Use Node.js 24 LTS, npm and Bash. The verified toolchain used Node 24.22.3, npm 11.19.1, Forge CLI 16.2.0, Forge API 8.6.1 and the nodejs24.x runtime. Root dependencies and the frontend share one npm lockfile. Forge CLI uses tools/forge/pnpm-lock.yaml and the project-pinned pnpm installed by npm ci. Run npm run setup:forge before using Forge and npm run audit:all to check both dependency trees.

```sh
npm ci
npm run setup:forge
# Skip the next command if /usr/bin/chromium or CHROME_PATH is available
npx playwright install chromium
npm run verify
npm run dev:mock
```

On Linux, use Playwright's documented system dependencies for Chromium. Set CHROME_PATH to the absolute path of an installed Chromium browser if necessary. The local Vite entry is /mock.html on loopback. Append ?panel or ?inactive to check the narrow panel or license prompt. Only index.html is built for Forge. No sample issues are inserted into Jira.

Run typecheck, lint, test or build individually with npm run. Verification runs strict TypeScript, ESLint, shell syntax checks, Vitest, Chromium smoke tests, the Vite production build, a backend bundle check and Forge manifest validation. Before registration the validator permits only the missing app.id error. Deployment additionally runs authenticated Forge lint. A Rollup notice about the React Flow client directive is harmless for this client-only bundle.

## Register once

Use an Atlassian developer account with access to the correct developer space and installation rights on a development site. Use interactive login or inject FORGE_EMAIL and FORGE_API_TOKEN from a CI secret manager. Never put tokens in command arguments, files, screenshots or logs.

```sh
npm run forge -- login
npm run forge -- whoami
npm run init:forge
```

If ReleaseGuard already exists, restore its complete app.id ARN from the original manifest or Developer Console **before** initialization. The script preserves an existing ID. With no ID it runs Forge create with the official Jira project page Custom UI template in a temporary directory and merges only its registered app ID into the project. Select your developer space and review any terms interactively. Commit the resulting manifest with your source. Do not run forge register again.

If template creation is interrupted, inspect .forge-init/location and Developer Console before retrying. Recover a registered ID by copying it from the console, or run the following from the project root if the temporary manifest is available.

```sh
node scripts/forge.mjs merge "$(cat .forge-init/location)/ReleaseGuard/manifest.yml"
```

Only clear the local initialization guard if you have established that registration never occurred. The delivered template intentionally lacks an ID until a real registration is available.

## Development deployment and installation

Use a bare host, with no scheme, path or port. Replace the example with your authorized site.

```sh
export JIRA_SITE=team-dev.atlassian.net
npm run deploy:dev
npm run smoke:dev
```

The script checks the account and development installations, runs npm ci, verifies the app, runs forge lint, deploys to development, then installs with an active test license on first use. Review the read:jira-work consent prompt. Existing compatible installations receive the deployment automatically. Inspect the installation status and scope changes before running UPGRADE=1 npm run deploy:dev for an approved major upgrade. Never uninstall to retry.

The smoke command checks the exact Jira site and development installation, queries successful deployments and summarizes known error codes from the last 30 minutes. It does not certify live UI behavior. Keep separate evidence of the following checks on a signed-in test site.

1. Verify the Blocks link type, priority names in src/domain/priorities.ts, site date returned by Jira serverInfo, issue linking and remaining estimates. Use a test version containing four visible open Medium issues A, B, C and D with 2, 3, 5 and 1 hours remaining and no overdue dates. Create Blocks links A → B, A → C, B → D and C → D.
2. With an active license, check Overview for REVIEW, 30 points, 3 blocked issues and A → C → D at 8 hours. Refresh and verify the timestamp. Test graph zoom, tracing, table links and the risk checklist. The A panel should show B and C directly and 3 unique downstream issues. Confirm a restricted user sees only permitted issues.
3. In the test fixture add D → A and refresh. Expect one cycle, NO-GO and no duration. Test an empty version and a missing estimate.
4. Use a fresh development installation on a dedicated test site for inactive-license checks. Run `DEV_LICENSE=inactive JIRA_SITE=other-dev.atlassian.net npm run deploy:dev`. Verify both the project dashboard and issue panel show only the administrator prompt. Check the installation license in Forge before and after testing. Forge CLI 16.2.0 ignores `--license` during upgrades. The script rejects an explicit DEV_LICENSE on an existing installation to avoid reporting a false switch. Keep the primary test site active. Use a separate fresh installation for trial testing.

## Licensing and data handling

One Paid via Atlassian edition uses platform trials. Every resolver checks the server-side Forge license before Jira access. The current active flag or a legacy isActive flag must be strictly true. Conflicts deny access. Inactive or missing licenses return LICENSE_REQUIRED. A failed lookup returns LICENSE_UNAVAILABLE with retry. Forge API 8.6.1 exposes isActive and active. Atlassian documents isActive as deprecated. Verify the required field on active, trial and inactive installations before shipping. No client switches, billing identifiers or purchase links are used.

The backend uses asUser with read:jira-work for project versions, serverInfo, enhanced JQL search and issue links. Project and issue IDs come from the resolver extension. Version IDs must belong to that project. There is no shared issue cache, persistent issue store, external egress, background job or write access. Diagnostics contain a code, elapsed time and correlation ID. Local CSS and scripts are bundled with the app. Inline styles support graph positioning.

Release analysis uses up to 500 visible issues. Narrow larger versions. Missing permissions can hide dependencies entirely. Visible out-of-version links are excluded and unverified external prerequisites for open work prevent GO. Impact counts include completed visible nodes, exclude the starting issue and deduplicate reachable issues. The panel withholds the count beyond 500 visited issues. Jira requests share a 20-second budget with at most two retries per 429 and a maximum individual wait of four seconds.

## Decision rules

A → B means A blocks B. Only Blocks links count. Done uses Jira's status category. Tarjan components detect open cycles including self-links. On an acyclic open graph the critical path maximizes remaining seconds in topological order. Any missing estimate switches the entire path to task count. This ignores resource contention.

| Factor | Points |
| --- | --- |
| Open P0 | 25 each, capped at 25 |
| Open P1 | 5 each, capped at 15 |
| Open with an open prerequisite | 20 × share of visible release issues |
| Open past due | 15 × share of visible release issues |
| Unfinished | 15 × share of visible release issues |
| Open cycles | 10 per component, capped at 10 |

Round the sum once. Missing due dates contribute no overdue points. Date coverage is reported separately. Open P0 or cycles force NO-GO. Otherwise partial data, empty releases, unmapped priorities or unverified prerequisites yield INCOMPLETE. Complete results use GO at 0–24, REVIEW at 25–49, HOLD at 50–74 and NO-GO at 75–100. These are heuristic recommendations, never failure probabilities.

## Production, Marketplace and rollback

After development acceptance and explicit production approval, run npm run deploy:prod from a verified clean commit. This runs verification, Forge lint and production deploy without test license or installation flags. Record the Git SHA, app ID, environment, deployment version, build tag and site from .deployments and the Developer Console. Archives outside Git report an unavailable SHA. Retain the records securely outside ephemeral CI workers.

Production deployment alone does not enable paid installations. Complete the [Marketplace checklist](docs/marketplace.md), link the correct Forge app, select Paid via Atlassian, configure trials and pricing, provide support and legal URLs and submit for review only with publishing authorization.

For rollback, build the previous verified commit in a separate checkout with the same app ID. Check permissions, major version and installation compatibility. Run the same environment-specific deployment, review any required upgrade and repeat smoke checks. Never delete the app or reset customer data.

### Atlassian references

[Registration](https://developer.atlassian.com/platform/forge/cli-reference/register/) · [Deploy](https://developer.atlassian.com/platform/forge/cli-reference/deploy/) · [Install](https://developer.atlassian.com/platform/forge/cli-reference/install/) · [App context](https://developer.atlassian.com/platform/forge/runtime-reference/app-context-api/) · [Enhanced search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/) · [Marketplace](https://developer.atlassian.com/platform/marketplace/listing-forge-apps/)
