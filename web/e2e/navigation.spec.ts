import { expect, test } from '@playwright/test'

test('navbar links open each page', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation')

  await nav.getByRole('link', { name: 'Моделі', exact: true }).click()
  await expect(page).toHaveURL(/\/models$/)
  await expect(page.getByRole('heading', { name: 'Моделі нейронних мереж' })).toBeVisible()

  await nav.getByRole('link', { name: 'Грати', exact: true }).click()
  await expect(page).toHaveURL(/\/play$/)
  await expect(page.getByRole('button', { name: 'Почати гру' })).toBeVisible()

  await nav.getByRole('link', { name: 'Головна', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Кинь виклик шаховому рушію!' })).toBeVisible()
})

test('a home preset opens the play page with its time control', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^5\+0/ }).click()

  await expect(page).toHaveURL(/\/play$/)
  await expect(page.getByText('5:00', { exact: true })).toHaveCount(2)
})

test('an unknown URL redirects to the home page', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Кинь виклик шаховому рушію!' })).toBeVisible()
})
