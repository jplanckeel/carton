import { expect, test } from '@playwright/test'

test('l’intro passe une fois, et jamais devant un invité', async ({ page }) => {
  const intro = page.locator('#intro')
  await page.goto('/connexion', { waitUntil: 'commit' })
  await expect(intro).toBeVisible()
  await expect(intro).toBeHidden()

  await page.reload()
  await expect(page.getByLabel('Adresse email')).toBeVisible()
  await expect(intro).toBeHidden()

  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/s/une-soiree', { waitUntil: 'commit' })
  await expect(page.locator('html')).not.toHaveClass(/intro/)
  expect(await page.evaluate(() => sessionStorage.getItem('intro'))).toBeNull()
})
