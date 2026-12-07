import { DAY_LENGTH_MS, GAME_DAYS } from '../game/day'
import { keepOpenLine } from './keepOpen'

const DAY_MINUTES = Math.round(DAY_LENGTH_MS / 60_000)
const DAYS_IN_WORDS: Record<number, string> = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
}

/** The home screen's short rules. */
export function HowToPlay({ isHost, isMainTab }: { isHost: boolean; isMainTab: boolean }) {
  return (
    <section className="panel how-to" aria-labelledby="how-to-title">
      <p className="eyebrow">Orientation</p>
      <h2 id="how-to-title">How to play</h2>
      <p className="muted">
        The Broker sells you leads. You and your partner turn lonely strangers into revenue. Get
        paid, don't get your persona reported, and trust your partner exactly as much as they
        deserve.
      </p>
      <ol>
        <li>
          <strong>Grab the lead</strong> in GeeMale. Opening an email marks it read for both of you,
          so say so out loud.
        </li>
        <li>
          <strong>Leads never stop coming.</strong> Every minute or so someone new answers one of
          your scam emails. Quick ones are a reply or two right there in GeeMale (reply as the fake
          company, then ask for the money). There are always more threads than the two of you can
          work, so split them up, pick the ones worth it, and let the rest go cold. Some will waste
          your time and never pay. Some won't wait.
        </li>
        <li>
          <strong>Research the mark</strong> on Snoogle, CreepCheck, WorkedUP, Threddit, InstaBrag
          and Fakebook (where his family overshares). The good stuff is never on page one. Player
          A's paid CreepCheck account shows full reports (address, relatives, salary); Player B only
          gets the free teasers. Each of you gets three <strong>free peeks</strong> a day into the
          other's tool: one locked CreepCheck row for B, one friends-only InstaBrag or Fakebook post
          for A. They're logged, and your partner can see the log.
        </li>
        <li>
          <strong>File facts</strong> into his Commotion dossier: click an underlined detail, or
          type one in. Typed facts can be wrong. He'll notice.
        </li>
        <li>
          <strong>Reply as Mila</strong> to Derek, the big job, in InstaBrag DMs: pick a reply, fill
          the blanks, pick a tone. You're both Mila, so keep her story straight.
        </li>
        <li>
          <strong>Get paid.</strong> Earn his trust, dodge the video call, then ask: the right
          story, the right amount, the right way to send it. Get greedy and he's gone. The money
          lands in the Wells Fargone account of whoever sent the ask; move it to the shared
          Operation account yourself. At 5 PM the Broker takes his quota from Operation and the rest
          splits 50/50. Come up short and it's debt on tomorrow's bill. SalesFarce keeps score: the
          quota, the pipeline, who's pulling their weight.
        </li>
        <li>
          <strong>Trust, but peek.</strong> Whoever collects can move less than they got, slip a
          side request into an ask, or work the mark on the side. Every cheat leaves traces: what
          the mark says, alerts in GeeMale, a free peek at your partner's Wells Fargone.
        </li>
        <li>
          <strong>Accuse your partner</strong> in SalesFarce → HR, pointing at evidence (⚖ Use as
          evidence on any email, message, deposit, peek or dossier entry). Right, and what they made
          off it is yours. Wrong, and you pay them a penalty and they’re immune for a while.
        </li>
        <li>
          <strong>The workday</strong> runs 9 to 5 on the office clock, which is about {DAY_MINUTES}{' '}
          real minutes. At 5 PM the books close and you both get the day's summary: the quota, the
          split, HR's rulings, and your own take (only you see that). Email leads nobody was
          answering go cold overnight; Derek waits. Click ready for the next morning, when your free
          peeks come back. The trial run is {DAYS_IN_WORDS[GAME_DAYS] ?? GAME_DAYS} days. At the
          very end, both personal accounts and every cheat are revealed.
        </li>
      </ol>
      <p className="muted">
        Talk over voice chat the whole time. {keepOpenLine(isHost, isMainTab)}
      </p>
    </section>
  )
}
