import { sum } from './helpers'
import type { GameState } from './types'

interface HandProps {
  label: string
  draws: number[]
  visible?: boolean[]
  busted: boolean
}

function Hand({ label, draws, visible, busted }: HandProps) {
  const shown = visible ? draws.filter((_, index) => visible[index]) : draws
  const total = sum(shown)
  const concealed = shown.length < draws.length
  const description = draws.length === 0
    ? 'No draws'
    : `${concealed ? 'Visible total' : 'Total'} ${total}`

  return (
    <div className="table-hand">
      <p className="table-reading">
        <span>{label}{busted && <span className="hand-bust" aria-hidden="true">Bust</span>}</span>
        <strong aria-hidden="true">{draws.length ? total : '—'}</strong>
        <span className="play-sr-only">{busted ? `Bust at ${total}` : description}</span>
      </p>
      <ol className="hand-draws" aria-label={`${label} draws`}>
        {draws.length === 0 && (
          <>
            <li className="draw-slot" aria-hidden="true" />
            <li className="draw-slot" aria-hidden="true" />
          </>
        )}
        {draws.map((draw, index) => {
          const face = !visible || visible[index] ? draw : null
          return (
            <li key={`${index}-${face}`} className="draw-slip"
              data-concealed={face === null || undefined}
              data-bust={busted && index === draws.length - 1 || undefined}>
              {face ?? <span className="play-sr-only">Hidden draw</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function GameTable({ state }: { state: GameState }) {
  return (
    <section className="game-table" aria-label="Blackjack table" data-scroll-mark>
      <p className="table-target">
        Target
        <strong>{Math.floor(state.T)}</strong>
      </p>
      <Hand label="You" draws={state.playerDraws} busted={state.outcome === 'playerBust'} />
      <Hand label="Dealer" draws={state.dealerDraws} visible={state.dealerVisible} busted={state.outcome === 'dealerBust'} />
    </section>
  )
}
