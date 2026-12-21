import { renderToString } from 'katex'
import { useLayoutEffect, useRef } from 'react'
import { useScrollLight } from '../useScrollLight'
import { integralRounds, type IntegralProblem } from './integrals'
import { SiteHeader } from './SiteHeader'
import { SiteLink } from './SiteLink'
import 'katex/dist/katex.min.css'
import './integrals-page.css'

function Formula({ source, display = false }: { source: string; display?: boolean }) {
  const html = renderToString(source, { displayMode: display, strict: 'error' })
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

function ProblemText({ text }: { text: string }) {
  return (
    <p>
      {text.split('$').map((part, index) => index % 2 === 0 ? part : <Formula key={index} source={part} />)}
    </p>
  )
}

function Problem({ problem, number, round }: { problem: IntegralProblem; number: number; round: string }) {
  return (
    <li id={`${round}-${number}`} className="integral-problem">
      {problem.before && <ProblemText text={problem.before} />}
      {problem.formula && (
        <div className="integral-equation" role="group" aria-label={`Problem ${number} formula`}>
          <div className="integral-expression">
            <Formula source={problem.formula} display />
          </div>
        </div>
      )}
      {problem.after && <ProblemText text={problem.after} />}
    </li>
  )
}

export function IntegralsPage() {
  const page = useRef<HTMLElement>(null)
  useScrollLight()

  useLayoutEffect(() => {
    const equations = page.current?.querySelectorAll<HTMLElement>('.integral-equation')
    if (!equations) return

    const narrowTouch = window.matchMedia('screen and (max-width: 600px) and (hover: none) and (pointer: coarse)')
    const widths = new WeakMap<Element, number>()

    function fit(equation: HTMLElement) {
      const expression = equation.firstElementChild as HTMLElement | null
      if (!expression) return
      if (!narrowTouch.matches) {
        // offsetWidth is measured before CSS zoom. Leave a pixel for rounding.
        const available = Math.max(1, equation.clientWidth - 1)
        const scale = Math.min(1, available / Math.max(1, expression.offsetWidth))
        expression.style.setProperty('--integral-fit', String(scale))
        equation.scrollLeft = 0
        equation.removeAttribute('tabindex')
      } else {
        expression.style.removeProperty('--integral-fit')
        // Narrow touch screens can still scroll oversized formulas with a keyboard.
        if (equation.scrollWidth > equation.clientWidth) equation.tabIndex = 0
        else equation.removeAttribute('tabindex')
      }
    }

    const fitAll = () => equations.forEach(fit)
    const observer = new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        if (widths.get(target) === contentRect.width) continue
        widths.set(target, contentRect.width)
        fit(target as HTMLElement)
      }
    })
    fitAll()
    equations.forEach(equation => observer.observe(equation))
    narrowTouch.addEventListener('change', fitAll)
    document.fonts.addEventListener('loadingdone', fitAll)
    return () => {
      observer.disconnect()
      narrowTouch.removeEventListener('change', fitAll)
      document.fonts.removeEventListener('loadingdone', fitAll)
    }
  }, [])

  return (
    <>
      <SiteHeader page="integrals" />
      <main ref={page} className="layout integrals-page" aria-labelledby="integrals-title">
        <section className="identity integrals-intro" aria-labelledby="integrals-title">
          <h1 id="integrals-title">Integration Bee Kaizo</h1>
          <p>
            This is an integration bee populated with problems deemed “too hard” for normal competitions. If you solve some of them or want me to write some for your competition, hit my line.
          </p>
          <p>
            <SiteLink href="https://artofproblemsolving.com/community/c7h3642597">Discuss solutions on AoPS</SiteLink>.
          </p>
          <nav className="integral-round-nav" aria-label="Integration bee rounds">
            {integralRounds.map(round => (
              <a key={round.id} href={`#${round.id}`}>{round.id === 'kniff' ? 'K.N.I.F.F.' : round.title}</a>
            ))}
          </nav>
        </section>
        <div className="content">
          {integralRounds.map(round => (
            <section className="integral-round" key={round.id} aria-labelledby={round.id}>
              <h2 id={round.id} data-scroll-mark>{round.title}</h2>
              <ol>
                {round.problems.map((problem, index) => (
                  <Problem key={index} problem={problem} number={index + 1} round={round.id} />
                ))}
              </ol>
            </section>
          ))}
          <footer className="integrals-commentary">
            <p>
              If you want to hear me commentate my own problems with YouTuber Silver, find us at{' '}
              <SiteLink href="https://www.youtube.com/@IntegrationBeeAustria">Integration Bee Austria on YouTube</SiteLink>.
            </p>
          </footer>
        </div>
      </main>
    </>
  )
}
