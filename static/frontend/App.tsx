import { createRoot } from "react-dom/client";
import { useState, useEffect, lazy, Suspense } from "react";
import type { Analysis } from "../../src/domain/analyze";
import type { Version, Action } from "../../src/jira/service";
import "./style.css";
const Network = lazy(() => import("./Network"));
type Call = (
  action: Action,
  payload?: { versionId: string },
) => Promise<unknown>;
type Impact = { blockedBy: string[]; blocks: string[]; count: number | null };
type Open = (key: string) => void;
const messages: Record<string, string> = {
  LICENSE_REQUIRED:
    "Ask your Jira administrator to start a trial or renew ReleaseGuard.",
  LICENSE_UNAVAILABLE: "License check unavailable.",
  UNAUTHORIZED: "Sign in to Jira and authorize access.",
  FORBIDDEN: "Jira access denied. Check project permissions.",
  INVALID_VERSION: "Version unavailable. Reload the list.",
  TIMEOUT: "Analysis timed out. Try a smaller release.",
  RATE_LIMITED: "Jira rate limit reached. Try again later.",
  REPEATED_CURSOR: "Jira repeated a page. Refresh to restart.",
  PARTIAL_FAILURE:
    "Jira returned incomplete data. Check issue linking and retry.",
  EMPTY: "No visible versions. Create a version in Jira and refresh.",
};
export function Links({ keys, open }: { keys: string[]; open: Open }) {
  return (
    <>
      {keys.length
        ? keys.map((k) => (
            <button className="link" key={k} onClick={() => open(k)}>
              {k}
            </button>
          ))
        : "None"}
    </>
  );
}
function Panel({ data, open }: { data: Impact; open: Open }) {
  return (
    <section>
      <h2>Issue impact</h2>
      <h3>Blocked by</h3>
      <Links keys={data.blockedBy} open={open} />
      <h3>Blocks</h3>
      <Links keys={data.blocks} open={open} />
      <p>
        Visible downstream ·{" "}
        <b>{data.count ?? "Incomplete (500 issue limit)"}</b>
      </p>
    </section>
  );
}
function Report({ data, open }: { data: Analysis; open: Open }) {
  const [tab, set] = useState("Overview");
  const {
    summary: s,
    risk,
    criticalPath: path,
    cycles,
    coverage: c,
    warnings,
  } = data;
  return (
    <>
      <header className={s.decision}>
        <strong>
          {s.decision === "GO" ? "✓" : "◇"} {s.decision}
        </strong>
        <span>{s.reason}</span>
      </header>
      {warnings.map((w) => (
        <p className="warning" key={w}>
          ⚠ {w}
        </p>
      ))}
      <small>
        Visible to you only · {s.total} issues · Due dates {c.dated}/{s.total} ·
        Site date {c.today}
      </small>
      <nav>
        {["Overview", "Dependencies", "Release Risk"].map((t) => (
          <button aria-pressed={t === tab} key={t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === "Overview" ? (
        <>
          <div className="metrics">
            {[
              ["Risk score", risk.score + " / 100"],
              ["Blocked", s.blocked],
              ["Overdue", s.overdue],
              ["Unfinished", s.open],
            ].map(([name, value]) => (
              <article key={name}>
                {name}
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <section>
            <h2>Critical path</h2>
            {path ? (
              <>
                <strong>
                  {path.unit === "tasks"
                    ? path.value + " tasks · estimates missing"
                    : Number((path.value / 3600).toFixed(3)) + " hours"}
                </strong>
                <div className="path">
                  {path.keys.map((k, i) => (
                    <span key={k}>
                      {i ? " → " : ""}
                      <Links keys={[k]} open={open} />
                    </span>
                  ))}
                </div>
              </>
            ) : cycles.length ? (
              "Unavailable until cycles are resolved."
            ) : s.open ? (
              "Incomplete analysis."
            ) : (
              "No open work."
            )}
            {cycles.map((group) => (
              <p key={group[0]}>
                ↻ Cycle · <Links keys={group} open={open} />
              </p>
            ))}
          </section>
        </>
      ) : tab === "Dependencies" ? (
        <Suspense fallback="Loading graph…">
          <Network data={data} open={open} />
        </Suspense>
      ) : (
        <section>
          <h2>Risk breakdown · {risk.score} / 100</h2>
          {risk.factors.map((f, i) => (
            <div className="factor" key={f.reason}>
              <b>
                {f.reason} · +{Number(f.points.toFixed(2))}
              </b>
              <small>
                {
                  [
                    f.keys.length + " × 25 (max 25)",
                    f.keys.length + " × 5 (max 15)",
                    ...[20, 15, 15].map((n) =>
                      s.total
                        ? n + " × " + f.keys.length + " / " + s.total
                        : "No issues",
                    ),
                    cycles.length + " × 10 (max 10)",
                  ][i]
                }
              </small>
              {f.keys.length > 0 && (
                <div>
                  {f.action} · <Links keys={f.keys} open={open} />
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      <p>
        <small>
          Advisory only. This heuristic score is not a failure probability. Jira
          releases remain under your control.
        </small>
      </p>
    </>
  );
}
function App({
  panel,
  call,
  open,
}: {
  panel: () => Promise<boolean>;
  call: Call;
  open: Open;
}) {
  const [versions, setVersions] = useState<Version[]>([]),
    [id, select] = useState(""),
    [error, setError] = useState(""),
    [busy, loading] = useState(true),
    [data, show] = useState<Analysis | Impact>(),
    [time, stamp] = useState("");
  async function load(value = "") {
    loading(true);
    setError("");
    show(undefined);
    async function get<T>(action: Action, payload?: { versionId: string }) {
      const result = (await call(action, payload)) as T & { error?: string };
      if (result.error) throw Error(result.error);
      return result;
    }
    try {
      const issue = await panel();
      const entitlement = await get<{ active: boolean }>("getEntitlement");
      if (!entitlement.active) throw Error("LICENSE_REQUIRED");
      if (issue) show(await get<Impact>("getIssueImpact"));
      else {
        const list = await get<Version[]>("listVersions");
        setVersions(list);
        if (!list.length) throw Error("EMPTY");
        const versionId = list.find((v) => v.id === value)?.id ?? list[0].id;
        select(versionId);
        show(await get<Analysis>("analyzeRelease", { versionId }));
      }
      stamp(new Date().toLocaleTimeString());
    } catch (e) {
      setError(
        e instanceof Error && Object.hasOwn(messages, e.message)
          ? e.message
          : "PARTIAL_FAILURE",
      );
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  if (error)
    return (
      <section role="alert">
        ⚠ {messages[error]}{" "}
        {error !== "LICENSE_REQUIRED" && (
          <button onClick={() => load(id)}>Retry</button>
        )}
      </section>
    );
  if (busy) return <p role="status">◌ Checking release dependencies…</p>;
  if (data && "blocks" in data) return <Panel data={data} open={open} />;
  return (
    <main>
      <div className="toolbar">
        <h1>ReleaseGuard</h1>
        <select
          aria-label="Version"
          value={id}
          onChange={(e) => load(e.target.value)}
        >
          {versions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} {v.releaseDate && "· " + v.releaseDate}
            </option>
          ))}
        </select>
        <button onClick={() => load(id)}>↻ Refresh</button>
        <small>Updated {time}</small>
      </div>
      {data && <Report data={data} open={open} />}
    </main>
  );
}
export function mount(panel: () => Promise<boolean>, call: Call, open: Open) {
  createRoot(document.getElementById("root")!).render(
    <App panel={panel} call={call} open={open} />,
  );
}
