import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlanPanel } from "../components/chat/PlanPanel.tsx";
import { runTurn } from "../lib/paf/adapter.ts";
import { getPlan } from "../lib/paf/api.ts";
import { rejoinRun, startRun } from "../lib/paf/runStore.ts";
import type { PlanSnapshot } from "../lib/paf/types.ts";

const snapshot: PlanSnapshot = {
  goal: "Goal",
  note: "Shared context",
  items: [{ id: "task-1", content: "Work", status: "pending", note: "Finding" }],
};
const markup = renderToStaticMarkup(React.createElement(PlanPanel, { plan: snapshot }));
assert.match(markup, /Goal/);
assert.match(markup, /Shared context/);
assert.match(markup, /Finding/);
const blockedMarkup = renderToStaticMarkup(React.createElement(PlanPanel, { plan: {
  goal: "", note: "", items: [
    { id: "p", content: "Parent", status: "blocked" },
    { id: "c", content: "Child", status: "pending", parent_id: "p" },
  ],
} }));
assert.match(blockedMarkup, /blocked by parent/);
assert.match(blockedMarkup, /top-level tasks completed/);
const empty: PlanSnapshot = { items: [], goal: "", note: "" };
const frame = (data: PlanSnapshot) => `event: plan\ndata: ${JSON.stringify(data)}\n\n`;
globalThis.fetch = async () => new Response(frame(snapshot) + frame(empty), {
  status: 200,
  headers: { "content-type": "text/event-stream" },
});
const seen: Array<PlanSnapshot | null> = [];
await runTurn("plan-test", "test", { onTurn: (turn) => seen.push(turn.plan) });
assert.ok(seen.some((plan) => plan?.goal === "Goal" && plan.items[0]?.note === "Finding"));
assert.deepEqual(seen.at(-1), empty);
const delivered: PlanSnapshot[] = [];
globalThis.fetch = async () => new Response(frame(snapshot) + frame(empty), { status: 200 });
await startRun("demo", "plan-run", "test", { onPlan: (plan) => delivered.push(plan) });
assert.ok(delivered.some((plan) => plan.goal === "Goal"));
assert.deepEqual(delivered.at(-1), empty);
const rejoined: PlanSnapshot[] = [];
globalThis.fetch = async (url) => String(url).includes("/approvals")
  ? Response.json({ approvals: [] })
  : new Response(frame(snapshot) + frame(empty), { status: 200 });
await rejoinRun("demo", "plan-rejoin", { onPlan: (plan) => rejoined.push(plan) });
assert.ok(rejoined.some((plan) => plan.goal === "Goal"));
assert.deepEqual(rejoined.at(-1), empty);
globalThis.fetch = async () => Response.json(snapshot);
assert.deepEqual(await getPlan("plan-test", "demo"), snapshot);
globalThis.fetch = async () => new Response("offline", { status: 503 });
assert.equal(await getPlan("plan-test", "demo"), null);
console.log("Plan snapshot and empty-frame checks passed");
