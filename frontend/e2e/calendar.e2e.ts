import { expect, test } from '@playwright/test'

import { chooseTime, confirmBooking } from './support.ts'

const PX_PER_MINUTE = 2 // lib/timeline.js

test('a barber drags a customer’s booking to another time', async ({ page }) => {
  const day = await chooseTime(page, 'Amy', '11:00')
  await confirmBooking(page, 'Calendar Guest')
  await expect(page.getByRole('heading', { name: 'See you soon!' })).toBeVisible()

  await page.goto(`/staff/appointments?date=${day}`)
  await page.getByLabel('Username').fill('amy')
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD ?? '')
  await page.getByRole('button', { name: 'Sign in' }).click()

  const block = page.getByRole('button', { name: /Calendar Guest/ })
  await expect(block).toContainText('11:00')
  await block.scrollIntoViewIfNeeded()
  const box = await block.boundingBox()
  if (!box) throw new Error('the booking is not on the screen')
  const x = box.x + box.width / 2
  const y = box.y + 10
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 30 * PX_PER_MINUTE, { steps: 10 })
  await page.mouse.up()

  const confirm = page.getByRole('group', { name: 'Confirm the move' })
  await expect(confirm).toContainText('Move to 11:30, Amy?')
  await confirm.getByRole('button', { name: 'Save' }).click()
  await expect(confirm).toBeHidden()

  // Not just on this screen: it comes back like this from the server.
  await page.reload()
  await expect(block).toContainText('11:30')
})

test('the staff panel asks for a sign-in', async ({ page }) => {
  await page.goto('/staff/appointments')
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible()
  await page.getByLabel('Username').fill('amy')
  await page.getByLabel('Password').fill('not the password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Wrong username or password')).toBeVisible()
})
