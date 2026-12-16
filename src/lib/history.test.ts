import { cached, history } from "./history.ts"
import { rememberNode } from "./api.ts"
for (const id of [1,2,3,4,5,6,11,12,13,14,15,50,60,99]) rememberNode(id, `u-${id}`)
import { done, eq } from "./test.ts"

// A stand-in hub: answers after a moment, counts what is in flight, refuses on request.
let inFlight = 0, most = 0, calls = 0
const order: string[] = []
let refuse = 0
globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? "{}"))
  const isLoad = body.params?.type === "load"
  if (isLoad) { calls++; order.push(`${String(body.params?.uuid).slice(2)}@${body.params?.hours}`); inFlight++; most = Math.max(most, inFlight) }
  await new Promise((r) => setTimeout(r, 20))
  if (isLoad) inFlight--
  if (isLoad && refuse > 0) {
    refuse--
    return new Response("查询历史的请求太多，稍后再试", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } })
  }
  return Response.json({ jsonrpc: "2.0", id: body.id, result: { count: 0, records: { [body.params.uuid]: [] }, tasks: [] } })
}) as typeof fetch

// Six at once from the page: never more than two at the hub.
await Promise.all([1, 2, 3, 4, 5, 6].map((id) => history(id, 1, 60)))
eq(most, 2, "two reads at a time at most")

// An urgent read goes ahead of those already waiting.
order.length = 0
const batch = [11, 12, 13, 14, 15].map((id) => history(id, 1, 60))
const urgent = history(99, 1, 60, { high: true })
await Promise.all([...batch, urgent])
eq(order.indexOf("99@1") <= 2, true, "the opened node is read among the first")

// Asked again within the minute: kept, no second read; the same read asked twice at once: one read.
calls = 0
await history(1, 1, 60)
eq(calls, 0, "a kept answer is reused")
await Promise.all([history(50, 1, 60), history(50, 1, 60, { high: true })])
eq(calls, 1, "one read for two askers")
eq(!!cached(50, 1, 60), true, "and it is kept")

// A refusal is waited out and asked again.
refuse = 2
calls = 0
const got = await history(60, 1, 60)
eq(calls, 3, "refused twice, answered the third time")
eq(got.data.step, 60, "with the answer")

// `fresh` asks again even when kept.
calls = 0
await history(60, 1, 60, { fresh: true })
eq(calls, 1, "fresh reads again")

done("history")
