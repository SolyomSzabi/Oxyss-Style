import { expect, test } from '@playwright/test'

import { chooseTime, confirmBooking } from './support.ts'

test('a customer books on a phone @phone', async ({ page }) => {
  await chooseTime(page, 'Cleo', '10:00')
  await confirmBooking(page, 'Phone Guest')

  await expect(page.getByRole('heading', { name: 'See you soon!' })).toBeVisible()
  await expect(page.getByText(/10:00–10:30/)).toBeVisible()
})

test('of two customers on the same time only one gets it', async ({ page, context }) => {
  const other = await context.newPage()
  const day = await chooseTime(page, 'Bob', '10:00')
  expect(await chooseTime(other, 'Bob', '10:00')).toBe(day)

  await Promise.all([confirmBooking(page, 'First Guest'), confirmBooking(other, 'Second Guest')])

  const booked = (tab: typeof page) => tab.getByRole('heading', { name: 'See you soon!' })
  const refused = (tab: typeof page) => tab.getByText('Someone booked this time in the meantime')
  for (const tab of [page, other]) await expect(booked(tab).or(refused(tab))).toBeVisible()
  expect([await booked(page).isVisible(), await booked(other).isVisible()].filter(Boolean)).toHaveLength(1)

  // The one who was late is back at the times, where 10:00 is no longer offered.
  const late = (await refused(page).isVisible()) ? page : other
  await expect(late.getByRole('button', { name: '10:30', exact: true })).toBeVisible()
  await expect(late.getByRole('button', { name: '10:00', exact: true })).toHaveCount(0)
})
