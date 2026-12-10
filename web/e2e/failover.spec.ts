import { expect, test } from '@playwright/test'

import { dragPiece } from './helpers.ts'

interface ClientMessage {
  type: string
  fen?: string
  remaining_time?: number
}

test('finishes the engine move on a new connection after the server drops mid-search', async ({
  page,
}) => {
  const connections: ClientMessage[][] = []

  await page.routeWebSocket('**/ws/game', (client) => {
    const server = client.connectToServer()
    const sent: ClientMessage[] = []
    const isFirst = connections.length === 0
    connections.push(sent)

    // The first server never answers the search, so a reply can only come after failover
    server.onMessage((message) => {
      if (isFirst && String(message).includes('best_move')) return
      client.send(message)
    })
    client.onMessage((message) => {
      const parsed = JSON.parse(String(message)) as ClientMessage
      sent.push(parsed)
      server.send(message)
      if (isFirst && parsed.type === 'calculate_move') {
        // Drop both sides mid-search, as a crashed instance would
        setTimeout(() => {
          void server.close()
          void client.close({ code: 1011, reason: 'server dropped' })
        }, 500)
      }
    })
  })

  await page.goto('/play')
  await page.getByRole('button', { name: '(1+1) Куля' }).click()
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await dragPiece(page, 'e2', 'e4')

  const firstMove = page.getByRole('row').first().getByRole('cell')
  await expect(firstMove.nth(2)).not.toBeEmpty({ timeout: 30_000 })
  await expect(page.getByText(/Помилка рушія|Немає з’єднання/)).toBeHidden()

  const lost = connections[0]?.find((m) => m.type === 'calculate_move')
  const resent = connections[1]?.find((m) => m.type === 'calculate_move')
  expect(connections[1]?.[0]?.type).toBe('init_game')
  expect(resent?.fen).toBe(lost?.fen)
  // Time spent on the dead server is subtracted from the engine's budget
  expect(resent?.remaining_time).toBeLessThan(lost?.remaining_time ?? 0)
})
