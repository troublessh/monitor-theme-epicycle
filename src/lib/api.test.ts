import { feed } from "./api.ts"
import { done, eq } from "./test.ts"

// Drive the feed's three timers directly. A stalled handshake may take just
// as long to close, so the socket does not emit a close event on its own.
const timers = new Map<number, () => void>()
const schedule = (fn: () => void, ms: number) => { timers.set(ms, fn); return ms }
const cancel = (ms: number) => timers.delete(ms)
const reads: ((r: Response) => void)[] = []
const flush = () => new Promise((resolve) => setImmediate(resolve))
const sockets: Socket[] = []
class Socket {
  static OPEN = 1
  readyState = 0
  onmessage!: (e: { data: string }) => void
  constructor() { sockets.push(this) }
  close() { this.readyState = 2 }
}
Object.assign(globalThis, {
  window: { setTimeout: schedule, setInterval: schedule },
  clearTimeout: cancel, clearInterval: cancel,
  document: { hidden: false, addEventListener() {} },
  location: { protocol: "https:", host: "example.invalid" },
  WebSocket: Socket,
  fetch: () => new Promise<Response>((resolve) => reads.push(resolve)),
})

const seen: unknown[] = []
feed((nodes) => seen.push(...nodes), (e) => seen.push(e.status))
timers.get(10_000)?.()
eq(sockets[0].readyState, 2, "the handshake times out even before open")
eq(timers.has(5_000), true, "polling begins without waiting for close")
timers.get(5_000)?.()
timers.get(15_000)?.()
eq(reads.length, 2, "one initial request and a poll")
eq(sockets.length, 2, "a new connection is attempted")
const socket = sockets.at(-1)!
socket.readyState = Socket.OPEN
socket.onmessage({ data: JSON.stringify({ nodes: ["live"] }) })
await flush()
reads[0](Response.json({ nodes: ["old"] }))
reads[1]?.(new Response(null, { status: 503 }))
await flush()
eq(seen, ["live"], "neither the initial request nor a poll can replace a live frame")
eq(timers.has(5_000), false, "a valid frame stops polling")
done("api")
