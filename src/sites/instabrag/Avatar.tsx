import { Photo } from '../../components/Photo'
import { getPerson, type PersonId } from '../../world'

/** A person's round profile picture (initials when they have no photo). */
export function Avatar({ personId, size }: { personId: PersonId; size: number }) {
  const person = getPerson(personId)
  return (
    <Photo
      name={person?.photo}
      label={person?.name ?? personId}
      alt={person?.name ?? personId}
      size={size}
      round
      className="ib-avatar"
    />
  )
}
