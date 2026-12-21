import { useEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { SiteHeaderLayout } from '../academic/SiteHeaderLayout'
import { useScrollLight } from '../useScrollLight'
import { GameTable } from './GameTable'
import { OrbitalStudy } from './OrbitalStudy'
import { TargetTrace } from './TargetTrace'
import { clampStake, sum } from './helpers'
import { createInitialState, reducer } from './reducer'
import type { Action, GameState, HandOutcome } from './types'
import './play-theme.css'

const results: Record<HandOutcome, string> = {
  playerBust: 'You bust',
  dealerBust: 'Dealer busts',
  playerWin: 'You win',
  dealerWin: 'Dealer wins',
  push: 'Push',
}

const payoutLabel = (payout: number) => payout < 0 ? `−${Math.abs(payout)}` : payout > 0 ? `+${payout}` : '0'

function RoundStatus({ state, total, payout }: { state: GameState; total: number; payout?: string }) {
  const result = state.outcome && results[state.outcome]
  const busted = state.outcome === 'playerBust' || state.outcome === 'dealerBust'
  const bustRisk = 100 - 10 * Math.max(0, Math.min(10, Math.floor(state.T - total)))

  return (
    <div className="round-status" role="status" aria-atomic="true">
      {state.bankroll <= 0 ? <span>{busted && <span className="play-sr-only">{result}. </span>}Out of KniffBucks</span>
        : state.phase === 'dealer' ? <span>Dealer’s turn</span>
        : state.phase === 'player' ? (
          <>
            <span>Your turn <span className="play-sr-only">at {total}</span></span>
            {total < state.T && <span className="round-note">Bust risk {bustRisk}%</span>}
          </>
        ) : result ? <span className={busted ? 'play-sr-only' : undefined}>{result}</span>
          : <span>Set a stake and deal</span>}
      {payout !== undefined && <span className="play-sr-only">{payout} KniffBucks</span>}
    </div>
  )
}

interface StakeProps {
  stake: number
  bankroll: number
  disabled: boolean
  onChange: (value: number) => void
}

function Stake({ stake, bankroll, disabled, onChange }: StakeProps) {
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <div className="stake">
      <label htmlFor="stake">Stake</label>
      <div className="stake-input">
        <button type="button" aria-label="Decrease stake" disabled={disabled || stake <= 1} onClick={() => onChange(stake - 1)}>−</button>
        <input
          id="stake" type="number" inputMode="numeric" min={1} max={Math.max(1, bankroll)} step={1}
          value={draft ?? (bankroll > 0 ? stake : '')} disabled={disabled}
          onChange={event => setDraft(event.target.value)}
          onBlur={() => {
            if (draft !== null && draft !== '') onChange(Number(draft))
            setDraft(null)
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
        />
        <button type="button" aria-label="Increase stake" disabled={disabled || stake >= bankroll} onClick={() => onChange(stake + 1)}>+</button>
      </div>
    </div>
  )
}

function Rules({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  return (
    <dialog
      className="play-rules" ref={dialog} aria-labelledby="rules-title"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}
    >
      <div className="rules-sheet">
        <header>
          <h2 id="rules-title">How to play</h2>
          <form method="dialog"><button className="play-link" type="submit" autoFocus>Close</button></form>
        </header>
        <dl>
          <dt>Play a hand</dt>
          <dd>Get closer to the target than the dealer without going over. Deal starts you with two numbers. Hit adds a random number from 1 to 10. Stand passes the turn.</dd>
          <dt>Dealer</dt>
          <dd>The dealer reveals its hidden draw, then draws at least once. It stops once its total reaches ⌊17T/21⌋, where T is the current target.</dd>
          <dt>Payout</dt>
          <dd>Win or lose the stake. A tie leaves your balance alone. Land exactly on the target and win or tie to earn an extra half stake, rounded down.</dd>
          <dt>Moving target</dt>
          <dd>The next target is 21 + ½T sin k. The session’s hit count k increases only when you press Hit. Both hands use the same target.</dd>
          <dt>Balance</dt>
          <dd>You start with 100 KniffBucks. Reset the session to start over.</dd>
        </dl>
      </div>
    </dialog>
  )
}

export default function PlayPage() {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    ...createInitialState(),
    stake: 10,
    lastPayout: undefined,
  }))
  const [handNumber, setHandNumber] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const nextActionAt = useRef(0)
  const total = sum(state.playerDraws)
  const betting = state.phase === 'betting'
  const outOfFunds = state.bankroll <= 0
  const stake = betting ? clampStake(state.stake, state.bankroll) : state.stake
  const canHit = state.phase === 'player' && total < state.T
  const payout = state.outcome && state.lastPayout !== undefined ? payoutLabel(state.lastPayout) : undefined
  useScrollLight()

  useEffect(() => {
    if (state.phase !== 'dealer') return
    const ticker = window.setInterval(() => dispatch({ type: 'dealerTick' }), 800)
    return () => window.clearInterval(ticker)
  }, [state.phase])

  function play(type: Extract<Action, { type: 'deal' | 'hit' | 'stand' | 'nextHand' }>['type']) {
    const now = performance.now()
    if (now < nextActionAt.current) return
    nextActionAt.current = now + 220
    if (betting && stake !== state.stake) dispatch({ type: 'setStake', value: stake })
    if (type === 'deal' || type === 'nextHand') setHandNumber(number => number + 1)
    dispatch({ type })
  }

  return (
    <div className="play-page">
      <SiteHeaderLayout page="play" />

      <main className="play-main">
        <div className="play-heading">
          <h1>Sinusoidal Blackjack</h1>
          <button className="play-link" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>Rules</button>
        </div>

        <div className="play-desk">
          <GameTable key={handNumber} state={state} />
          <TargetTrace target={state.T} hits={state.k} />
          <section className="play-ledger" aria-label="Balance and stake" data-scroll-mark>
            <div className="play-balance">
              <div className="balance-heading">
                <span>KniffBucks</span>
                {!outOfFunds && (
                  <button type="button" className="play-link reset-session" aria-label="Reset session" onClick={() => window.location.reload()}>
                    Reset
                  </button>
                )}
              </div>
              <div className="balance-amount">
                <strong>{state.bankroll}</strong>
                {payout !== undefined && <span className="balance-payout" aria-hidden="true">{payout}</span>}
              </div>
            </div>
            <Stake stake={stake} bankroll={state.bankroll} disabled={!betting || outOfFunds}
              onChange={value => dispatch({ type: 'setStake', value })} />
          </section>
          <section className="play-controls" aria-label="Hand controls" data-scroll-mark>
            <RoundStatus state={state} total={total} payout={payout} />
            <div className="play-actions">
              <button
                ref={primary} type="button" className="play-key play-key-primary"
                aria-disabled={!betting && !canHit}
                onClick={() => {
                  if (outOfFunds) window.location.reload()
                  else if (betting) play(state.outcome ? 'nextHand' : 'deal')
                  else if (canHit) play('hit')
                }}
              >
                {outOfFunds ? 'New session' : betting ? state.outcome ? 'Next hand' : 'Deal' : 'Hit'}
              </button>
              {!betting && (
                <button type="button" className="play-key" aria-disabled={state.phase !== 'player'}
                  onClick={() => {
                    if (state.phase !== 'player') return
                    play('stand')
                    primary.current?.focus({ preventScroll: true })
                  }}
                >Stand</button>
              )}
            </div>
          </section>
        </div>
        <OrbitalStudy step={handNumber + state.k} />
      </main>

      <Rules dialog={dialog} />
    </div>
  )
}
