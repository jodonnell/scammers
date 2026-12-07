// The Broker's note at close of business, to the shared inbox. Both players see the pot, so the
// note says nothing the Operation account's history doesn't.

import { formatAmount } from '../jobs'
import type { EmailAddress, NewEmail } from '../mail'
import type { Settlement } from './index'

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
