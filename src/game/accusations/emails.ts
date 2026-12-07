// HR's rulings, to the shared inbox (chunk 4.4). Both players get the same email: the charge, the
// job, the verdict and the money. Never what HR found beyond the charge itself: a dismissal reads
// the same whether there was nothing, something else, or the evidence just didn't connect.

import { formatGameStamp } from '../clock'
import { formatAmount } from '../jobs'
import type { EmailAddress, NewEmail } from '../mail'
import { CHARGE_INFO, type Charge } from './index'

export const HR_FROM: EmailAddress = {
  name: 'SalesFarce HR',
  address: 'people-ops@salesfarce.example',
}

const SIGN = '\n\n— Dolores\nHuman Resources (all of it)'

export interface Ruling {
  id: string
  /** Player ids: the email names them as each reader sees them (personalize, in ../mail). */
  accuser: string
  accused: string
  charge: Charge
  /** The mark's name. */
  job: string
  evidence: number
  at: number
  upheld: boolean
  amount: number
  immuneUntil?: number
}

export function hrEmail(r: Ruling): NewEmail {
  const links = [
    { label: 'Open the case file', route: ['salesfarce', 'hr'] },
    { label: 'Open Wells Fargone', route: ['wellsfargone', 'account', 'personal'] },
  ]
  const people = { accuser: r.accuser, accused: r.accused }
  const items = r.evidence === 1 ? 'one piece of evidence' : `${r.evidence} pieces of evidence`
  const filed = `{Accuser} filed a complaint at ${formatGameStamp(r.at, r.at)} against {accused}: ${CHARGE_INFO[r.charge].phrase}, on the ${r.job} account. Attached: ${items}.\n\n`
  if (r.upheld) {
    const money =
      r.amount > 0
        ? `A settlement of ${formatAmount(r.amount)} goes from {accused’s} personal account to {accuser’s}. Whatever the account can’t cover today comes out of {accused’s} next profit shares. HR does not do payment plans, except this one.`
        : `There was nothing to recover: whatever it was didn’t pay. {Accuser} gets the satisfaction, which is non-taxable.`
    return {
      kind: 'hr',
      from: HR_FROM,
      subject: `Case ${r.id.toUpperCase()}: complaint against {accused} upheld`,
      body: [
        filed,
        `HR has reviewed the evidence and the complaint is UPHELD.\n\n`,
        `${money}\n\n`,
        `This matter is now closed and can’t be raised again. Please remember that SalesFarce is a family, and families steal from each other in a spirit of trust.`,
        SIGN,
      ],
      links,
      people,
    }
  }
  const immunity = r.immuneUntil
    ? ` {Accused} can’t be the subject of another complaint until ${formatGameStamp(r.immuneUntil, r.at)}, and nothing done before then can be held against {accused} later.`
    : ''
  return {
    kind: 'hr',
    from: HR_FROM,
    subject: `Case ${r.id.toUpperCase()}: complaint against {accused} dismissed`,
    body: [
      filed,
      `HR has reviewed the evidence and the complaint is DISMISSED: it isn’t supported by the evidence. HR doesn’t say more than that. HR never says more than that.\n\n`,
      `Defamation settlement: ${formatAmount(r.amount)} from {accuser’s} personal account to {accused’s}, already moved.${immunity}\n\n`,
      `Please direct any further concerns to the suggestion box, which is a shredder.`,
      SIGN,
    ],
    links,
    people,
  }
}
