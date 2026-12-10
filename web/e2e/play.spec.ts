import { expect, test } from '@playwright/test'

import { dragPiece } from './helpers.ts'

test('plays a move and receives the engine reply', async ({ page }) => {
  await page.goto('/play')
  // The shortest preset keeps the engine's thinking time to a few seconds
  await page.getByRole('button', { name: '(1+1) Куля' }).click()
  await page.getByRole('button', { name: 'Почати гру' }).click()

  await dragPiece(page, 'e2', 'e4')

  await expect(page.locator('[data-square="e4"] [data-piece="wP"]')).toBeVisible()
  const firstMove = page.getByRole('row').first().getByRole('cell')
  await expect(firstMove.nth(1)).toHaveText('e4')
  // The engine's reply fills the black column of move 1
  await expect(firstMove.nth(2)).not.toBeEmpty({ timeout: 30_000 })
  await expect(page.getByText('Думає...')).toBeHidden()
  await expect(page.getByText(/Помилка рушія|Немає з’єднання/)).toBeHidden()
})
