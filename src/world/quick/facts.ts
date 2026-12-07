import type { FactDef } from '../types'

// Researchable details for the quick scams. Most quick scams need nothing; these few reward a
// thirty-second Snoogle search (or a careful read of the mark's own email).

export const QUICK_FACTS: FactDef[] = [
  {
    id: 'glenda.business',
    subject: 'glenda',
    field: 'business',
    value: 'Thorpe & Daughters Bakery',
    display: 'Thorpe & Daughters Bakery',
    aliases: ['Thorpe and Daughters', 'Thorpe & Daughters'],
  },
  {
    id: 'glenda.supplier',
    subject: 'glenda',
    field: 'supplier',
    value: 'Millstone Flour Co.',
    display: 'Millstone Flour Co.',
    aliases: ['Millstone Flour', 'Millstone'],
  },
  {
    id: 'doreen.grandson',
    subject: 'doreen',
    field: 'relatives',
    value: 'Tyler',
    display: 'Tyler',
    aliases: ['grandson Tyler', 'Tyler Baxter'],
  },
  {
    id: 'trevor.vehicle',
    subject: 'trevor',
    field: 'vehicle',
    value: 'lime-green Zephyr hatchback',
    display: 'Lime-green Zephyr hatchback',
    aliases: ['Zephyr hatchback', 'Zephyr', 'green Zephyr', 'lime green Zephyr'],
  },
  {
    id: 'howard.lostCoin',
    subject: 'howard',
    field: 'cryptoHistory',
    value: 'PupCoin',
    display: 'PupCoin',
    aliases: ['Pup Coin', 'PUP'],
  },
  {
    id: 'bev.greatUncle',
    subject: 'bev',
    field: 'relatives',
    value: 'Bartholomew Kowalczyk',
    display: 'Bartholomew Kowalczyk',
    aliases: ['Bartholomew', 'Uncle Bart', 'Bart Kowalczyk', 'great-uncle Bartholomew'],
  },
  {
    id: 'earl.pumpkins',
    subject: 'earl',
    field: 'interests',
    value: 'competition pumpkins',
    display: 'Competition pumpkins',
    aliases: ['pumpkins', 'giant pumpkins'],
  },
]
