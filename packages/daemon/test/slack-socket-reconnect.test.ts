import { SocketModeReceiver } from '@slack/bolt'
import type { FetchFunction } from '@slack/web-api'
import { describe, expect, it } from 'vitest'
import { socketModeClientOptions } from '../src/slack/connection.js'

// 2026-12-01: henry lost its network for about a minute. The socket client's
// apps.connections.open call ran out of retries, socket-mode treated the network
// error as unrecoverable, and Slack stayed disconnected until a manual restart.
describe('Slack socket reconnect after a network drop', () => {
  it('keeps asking for a socket URL past the send queue retry budget', async () => {
    let calls = 0
    const flaky: FetchFunction = async () => {
      calls += 1
      if (calls <= 3) throw new TypeError('fetch failed')
      return new Response(JSON.stringify({ ok: true, url: 'wss://example.invalid/link' }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    }
    // The same wiring realSocketModeApp uses: Bolt hands installerOptions.clientOptions to its SocketModeClient.
    const { client } = new SocketModeReceiver({
      appToken: 'xapp-test',
      installerOptions: {
        clientOptions: socketModeClientOptions({ fetch: flaky, timeout: 1000, retryConfig: { retries: 2 } })
      }
    })
    const retrieve = (client as unknown as { retrieveWSSURL(s: AbortSignal): Promise<string> }).retrieveWSSURL.bind(
      client
    )
    await expect(retrieve(new AbortController().signal)).resolves.toBe('wss://example.invalid/link')
    expect(calls).toBe(4)
  }, 30_000)
})
