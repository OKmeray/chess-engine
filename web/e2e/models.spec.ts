import { expect, test } from '@playwright/test'

test('lists models from the database and opens one to play', async ({ page }) => {
  await page.goto('/models')

  const firstCard = page.getByRole('article').first()
  await expect(firstCard).toBeVisible()
  const title = (await firstCard.getByText(/^Модель #\d+$/).textContent()) ?? ''
  const modelId = title.replace('Модель #', '')

  await firstCard.getByRole('button', { name: 'Деталі' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(title)

  await dialog.getByRole('link', { name: 'Грати з моделлю' }).click()
  await expect(page).toHaveURL(/\/play$/)
  await expect(page.getByLabel('Модель нейронної мережі')).toHaveValue(modelId)
})
