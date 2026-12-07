// The Broker's note at close of business, to the shared inbox. Both players see the pot, so the
// note says nothing the Operation account's history doesn't.

import { formatAmount } from '../jobs'
import type { EmailAddress, NewEmail } from '../mail'
import { viaFor, type Settlement, type Transaction } from './index'
import { LARGE_ALERT_BRACKETS } from './tuning'

export const BROKER: EmailAddress = { name: 'The Broker', address: 'the.broker@geemale.com' }

const SIGN = '\n\n— B'

export function settlementEmail(s: Settlement): NewEmail {
  const owed = s.quota + s.debtBefore
  const links = [{ label: 'Open Wells Fargone', route: ['wellsfargone', 'account', 'operation'] }]
  if (s.shortfall === 0) {
    const what =
      s.debtBefore > 0
        ? `Got the ${formatAmount(s.paid)}: today’s ${formatAmount(s.quota)} and the ${formatAmount(s.debtBefore)} you owed me. We’re square. For now.`
        : `Got the ${formatAmount(s.paid)}. The operation lives to see another morning.`
    const split = Object.values(s.shares).some((n) => n > 0)
      ? `What was left went to your personal accounts, half each. Spend it somewhere I can’t see.`
      : `There was nothing left over to split. Exactly the quota. Either you’re very precise or you’re very lucky, and I don’t trust luck.`
    return {
      kind: 'statement',
      from: BROKER,
      subject: `Day ${s.day}: received`,
      body: [`${what}\n\n${split}\n\nSame number tomorrow. Don’t get comfortable.`, SIGN],
      links,
    }
  }
  const had =
    s.paid > 0
      ? `Your Operation account had ${formatAmount(s.paid)}. I took ${formatAmount(s.paid)}.`
      : `Your Operation account had nothing in it. I took nothing, which is the worst thing anyone has ever handed me.`
  const owedLine =
    s.debtBefore > 0
      ? `You owed me ${formatAmount(owed)} today, counting the ${formatAmount(s.debtBefore)} from before.`
      : `The quota was ${formatAmount(s.quota)}.`
  return {
    kind: 'statement',
    from: BROKER,
    subject: `Day ${s.day}: you’re short`,
    body: [
      `${owedLine} ${had}\n\n`,
      `That leaves ${formatAmount(s.shortfall)}, which you now owe me on top of tomorrow’s number. I don’t charge interest. I charge attention, and I’ve started paying a lot of it to you two.\n\n`,
      `Nothing goes to your personal accounts today. There’s nothing left to split.\n\nFix it.`,
      SIGN,
    ],
    links,
  }
}

// ---- Money arriving (chunk 4.3) ----
//
// Every personal account on the operation's business profile sends its alerts to the shared
// inbox (the Broker set the accounts up, and he likes to be cc'd). So money landing with one
// player can show up in front of both:
// - a "large deposit" alert from Wells Fargone for $5,000 or more, which says only which
//   bracket it's in ("$10,000 or more") and which account (by its last four digits);
// - a PocketPigeon notice for any PocketPigeon payment, with the exact amount.
// Either can be deleted, which leaves a gap with the deleter's name on it.

export const WF_ALERTS: EmailAddress = {
  name: 'Wells Fargone Alerts',
  address: 'alerts@wellsfargone.example',
}

export const POCKET_PIGEON: EmailAddress = {
  name: 'PocketPigeon',
  address: 'coo@pocketpigeon.example',
}

const PIGEON_NOTES = ['💸', 'as discussed', 'hope this helps', '🙏', 'for the thing', '❤️']

/** The emails a payment into a personal account sends to the shared inbox (maybe none). */
export function incomingEmails(tx: Transaction, digits: string, senderName: string): NewEmail[] {
  const out: NewEmail[] = []
  const links = [{ label: 'Open Wells Fargone', route: ['wellsfargone'] }]
  if (tx.kind === 'payment' && tx.from.kind === 'mark' && tx.from.via === viaFor('pigeon')) {
    const note = PIGEON_NOTES[tx.amount % PIGEON_NOTES.length]!
    out.push({
      kind: 'payment',
      from: POCKET_PIGEON,
      subject: `${senderName} sent you ${formatAmount(tx.amount)}`,
      body: [
        `${senderName} sent you ${formatAmount(tx.amount)}.00 on PocketPigeon.\n\n`,
        `Note: “${note}”\n\n`,
        `It’s already in your linked checking account ending in ${digits}. No need to thank them. We did it for you, with a sticker.\n\n`,
        `🐦 PocketPigeon. Money with wings. Fees with talons.`,
      ],
      links,
    })
  }
  const bracket = LARGE_ALERT_BRACKETS.find((b) => tx.amount >= b)
  if (bracket !== undefined) {
    out.push({
      kind: 'payment',
      from: WF_ALERTS,
      subject: `Large deposit to checking ...${digits}`,
      body: [
        `An incoming deposit of ${formatAmount(bracket)} or more was posted to Everyday Personal Checking ending in ${digits}.\n\n`,
        `For your security, we never put the exact amount in an email. Sign on to see it.\n\n`,
        `If you recognize this deposit, no action is needed. If you don’t, congratulations, and please don’t tell us.\n\n`,
        `— Wells Fargone Alerts. We’ll find it eventually.`,
      ],
      links,
    })
  }
  return out
}
