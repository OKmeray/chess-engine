import type { Page } from '@playwright/test'

/** Drags a piece with real pointer events, as react-chessboard's drag sensor expects. */
export async function dragPiece(page: Page, from: string, to: string) {
  const source = await page.locator(`[data-square="${from}"]`).boundingBox()
  const target = await page.locator(`[data-square="${to}"]`).boundingBox()
  if (!source || !target) throw new Error(`square ${from} or ${to} is not visible`)

  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 })
  await page.mouse.up()
}
