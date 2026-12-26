#!/usr/bin/env bash
# After setup, Forge login and registration: JIRA_SITE=team-dev.atlassian.net npm run deploy:dev
set -euo pipefail
umask 077
mode=${1:-}
case "$mode" in
 development|smoke)
   [[ ${JIRA_SITE:-} =~ ^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.atlassian\.net$ ]] || { echo 'Set JIRA_SITE to a bare Jira Cloud hostname.' >&2; exit 2; };;
 production|init) ;;
 *) exit 2;;
esac
app=$(node scripts/forge.mjs id)
if [[ $mode == init && -n $app ]]; then echo "Already registered: $app"; exit 0; fi
forge_bin="$PWD/tools/forge/node_modules/.bin/forge"
forge(){ "$forge_bin" "$@"; }
forge --version
forge whoami
if [[ $mode == init ]]; then
 mkdir .forge-init || { echo 'Inspect .forge-init and Developer Console for an existing registration before retrying.' >&2; exit 1; }
 tmp=$(mktemp -d)
 echo "$tmp" > .forge-init/location
 echo "Template workspace: $tmp"
 (cd "$tmp" && forge create ReleaseGuard --template jira-project-page-custom-ui --skip-dependencies)
 node scripts/forge.mjs merge "$tmp/ReleaseGuard/manifest.yml"
 exit 0
fi
[[ -n $app ]] || { echo 'Missing app.id. Run npm run init:forge first.' >&2; exit 1; }
installed(){
 forge install list -e development --json | node scripts/forge.mjs installed
}
if [[ $mode == smoke ]]; then
 [[ $(installed) == yes ]] || { echo 'Jira development installation missing.' >&2; exit 1; }
 forge deploy list -e development --json | node scripts/forge.mjs version
 forge logs -e development --since 30m --limit 50 | node scripts/forge.mjs logs
 echo 'Installation checked. Live UI, permissions, active and inactive license scenarios require the README checklist.'
 exit 0
fi
if [[ $mode == development ]]; then
 license=${DEV_LICENSE:-active}
 [[ $license == active || $license == inactive ]] || exit 2
 existing=$(installed)
 if [[ $existing == yes && -n ${DEV_LICENSE:-} ]]; then
   echo "DEV_LICENSE only applies to a new installation. Forge upgrades retain the current license." >&2
   exit 2
 fi
fi
npm ci
npm run setup:forge
npm run verify
forge lint
mkdir -p .deployments
record=".deployments/$(date -u +%Y%m%dT%H%M%SZ)-$mode.txt"
sha=$(git rev-parse HEAD 2>/dev/null || echo unavailable)
site=none
if [[ $mode == development ]]; then site="$JIRA_SITE"; fi
echo "sha=$sha app=$app environment=$mode target=$site" > "$record"
forge deploy --environment "$mode" --non-interactive
forge deploy list -e "$mode" --json | node scripts/forge.mjs version | tee -a "$record"
if [[ $mode == development ]]; then
 args=(--environment development --site "$JIRA_SITE" --product Jira)
 if [[ $existing == no ]]; then
   forge install "${args[@]}" --license "$license"
 elif [[ ${UPGRADE:-0} == 1 ]]; then
   forge install "${args[@]}" --upgrade
 else
   echo 'Existing installation retained. Review scope changes before UPGRADE=1.'
 fi
 [[ $(installed) == yes ]]
 echo "installed=$site" >> "$record"
fi
