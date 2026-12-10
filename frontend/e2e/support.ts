import { type Page, expect } from '@playwright/test'

/**
 * Goes through the booking steps up to the contact details, like a customer would: the
 * barber, the haircut, the first open day of next month and `time`. Returns the day.
 */
export async function chooseTime(page: Page, barber: string, time: string): Promise<string> {
  await page.goto('/en/booking')
  await page.getByRole('button', { name: barber }).click()
  await page.getByRole('button', { name: /^Haircut/ }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByRole('heading', { name: 'Choose a day and time' })).toBeVisible()
  const loaded = page.waitForResponse(/available-dates/)
  await page.getByRole('button', { name: 'Next month' }).click()
  await loaded
  await page.locator('table').getByRole('button').first().click()
  await page.getByRole('button', { name: time, exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your details' })).toBeVisible()

  const day = new URL(page.url()).searchParams.get('date')
  if (!day) throw new Error('the chosen day is not in the address')
  return day
}

export async function confirmBooking(page: Page, name: string) {
  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Phone').fill('0740 000 000')
  await page.getByLabel('Email').fill('guest@example.com')
  await page.getByRole('button', { name: 'Confirm booking' }).click()
}
