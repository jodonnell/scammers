import { f, txt } from '../text'
import type { WorkedUpProfilePage } from '../types'

export const DEREK_WORKEDUP: WorkedUpProfilePage[] = [
  {
    id: 'wu-derek',
    kind: 'workedupProfile',
    site: 'workedup',
    access: 'public',
    personId: 'derek',
    photo: 'derek-headshot',
    headline: txt`${f('derek.jobTitle')} at ${f('derek.employer')} | Distributed systems | Making payments boring (complimentary)`,
    location: txt`${f('derek.city', 'Portland, Oregon Metropolitan Area')}`,
    connections: 412,
    about: txt`I build the part of the payments stack nobody notices until it breaks. 12 years of backend work, mostly in systems where "eventual consistency" means someone eventually yells at me. Open to interesting conversations. Not open to recruiters who open with "Hey rockstar".`,
    experience: [
      {
        title: txt`${f('derek.jobTitle')}`,
        company: txt`${f('derek.employer')}`,
        dates: '2021 – present',
        description: txt`Lead on the ledger service. Cut settlement latency by 40%. Wrote the incident runbook titled "Do Not Panic (Panic Slightly)". Fully remote.`,
      },
      {
        title: txt`Backend Engineer`,
        company: txt`${f('derek.employer')}`,
        dates: '2019 – 2021',
        description: txt`Migrated 9 years of transactions without losing a cent. Lost several years of my life instead.`,
      },
      {
        title: txt`Software Engineer`,
        company: txt`Ledgerly`,
        dates: '2014 – 2019',
        description: txt`Built invoicing APIs. Ledgerly was acquired and shut down in the same press release.`,
      },
    ],
    education: ['Cascadia Polytechnic: B.S. Computer Science, 2010'],
    skills: ['Go', 'PostgreSQL', 'Distributed systems', 'Incident response', 'Saying “it depends”'],
  },
  {
    id: 'wu-mila',
    kind: 'workedupProfile',
    site: 'workedup',
    access: 'public',
    personId: 'mila',
    photo: 'mila-profile',
    headline: txt`${f('mila.job')} | I make apps less confusing | Available for projects`,
    location: txt`Remote`,
    connections: 189,
    about: txt`I help small teams turn "the users are confused" into "the users are slightly less confused". Research, wireframes, and the courage to say the button should be bigger.`,
    experience: [
      {
        title: txt`${f('mila.job')}`,
        company: txt`Self-employed`,
        dates: '2022 – present',
        description: txt`Clients include two startups, a dentist and a man who wanted "a rideshare app, but for soup".`,
      },
      {
        title: txt`Product Designer`,
        company: txt`Brightlane Studio`,
        dates: '2018 – 2022',
      },
    ],
    education: ['Westmoor College of Art: B.F.A. Interaction Design, 2017'],
    skills: ['User research', 'Wireframing', 'Prototyping', 'Gently disagreeing with clients'],
  },
  {
    id: 'wu-derrick',
    kind: 'workedupProfile',
    site: 'workedup',
    access: 'public',
    personId: 'derrick',
    headline: txt`Real Estate Agent at Pollard Premier Realty | Top 1% Portland | Let’s Talk Square Footage!!`,
    location: txt`Portland, Oregon Metropolitan Area`,
    connections: 500,
    about: txt`Every house has a story. My job is to tell that story at the highest possible price. 22 years in Portland real estate. Ask me about my podcast, “Closing Time with Derrick”.`,
    experience: [
      {
        title: txt`Founder & Principal Broker`,
        company: txt`Pollard Premier Realty`,
        dates: '2009 – present',
        description: txt`Sold 600+ homes. Smiled in 600+ yard signs.`,
      },
    ],
    education: ['Rosemont Community College'],
    skills: ['Negotiation', 'Staging', 'Handshakes', 'Bus bench advertising'],
  },
]
