import { useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";
import type { Analysis } from "../../src/domain/analyze";
import { adjacency, downstream } from "../../src/domain/graph";
import { Links } from "./App";
export default function Network({
  data,
  open,
}: {
  data: Analysis;
  open: (key: string) => void;
}) {
  const [focus, set] = useState("");
  const {
    graph: { nodes, edges },
    cycles,
    criticalPath,
  } = data;
  const path = criticalPath?.keys ?? [];
  const keys = nodes.map((n) => n.key);
  const up = adjacency(keys, edges, true),
    down = adjacency(keys, edges);
  const ancestors = new Set(downstream(up, focus)),
    children = new Set(downstream(down, focus));
  const layout = useMemo(() => {
    const g = new dagre.graphlib.Graph()
      .setGraph({ rankdir: "LR" })
      .setDefaultEdgeLabel(() => ({}));
    nodes.forEach((n) => g.setNode(n.key, { width: 156, height: 54 }));
    edges.forEach(([a, b]) => g.setEdge(a, b));
    dagre.layout(g);
    return g;
  }, [nodes, edges]);
  function label(k: string) {
    return [
      cycles.some((c) => c.includes(k)) ? "↻ Cycle" : "",
      path.includes(k) ? "◆ Path" : "",
      k === focus
        ? "Selected"
        : ancestors.has(k)
          ? "↑ Upstream"
          : children.has(k)
            ? "↓ Downstream"
            : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  return (
    <>
      <p>
        Select an issue to trace dependencies. Arrows point from blocker to
        dependent.{" "}
        {focus && <button onClick={() => set("")}>Clear selection</button>}
      </p>
      <div className="canvas">
        <ReactFlow
          fitView
          minZoom={0.02}
          nodesDraggable={false}
          nodesConnectable={false}
          onNodeClick={(_, n) => set(n.id)}
          nodes={nodes.map((n) => {
            const { x, y } = layout.node(n.key),
              tag = label(n.key);
            return {
              id: n.key,
              position: { x: x - 78, y: y - 27 },
              sourcePosition: Position.Right,
              targetPosition: Position.Left,
              data: {
                label: (
                  <>
                    <b>{n.key}</b>
                    <br />
                    {tag || (n.done ? "Done" : "Open")}
                  </>
                ),
              },
              style: {
                width: 156,
                minHeight: 54,
                background:
                  focus === n.key
                    ? "#b2e8fa"
                    : tag.includes("Cycle")
                      ? "#ffded6"
                      : tag
                        ? "#def5ee"
                        : "white",
              },
            };
          })}
          edges={edges.map(([source, target]) => {
            const cycle = cycles.some(
                (c) => c.includes(source) && c.includes(target),
              ),
              onPath =
                path.includes(source) &&
                path[path.indexOf(source) + 1] === target;
            return {
              id: source + ">" + target,
              source,
              target,
              markerEnd: { type: MarkerType.ArrowClosed },
              style: {
                stroke: cycle ? "#bd381b" : onPath ? "#00695e" : "#748399",
                strokeWidth: cycle || onPath ? 3 : 1.5,
              },
            };
          })}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Issue",
                "State",
                "Blocked by",
                "Blocks",
                "Downstream",
                "Trace",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nodes.map((n) => (
              <tr key={n.key}>
                <td>
                  <Links keys={[n.key]} open={open} /> {n.summary}
                </td>
                <td>
                  {n.done ? "Done" : "Open"} · {n.level ?? "Not configured"}
                </td>
                <td>
                  <Links keys={[...up.get(n.key)!]} open={open} />
                  {n.external && " External prerequisite excluded"}
                </td>
                <td>
                  <Links keys={[...down.get(n.key)!]} open={open} />
                </td>
                <td>{n.impact}</td>
                <td>
                  <button onClick={() => set(n.key)}>Trace {n.key}</button>{" "}
                  {label(n.key)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
