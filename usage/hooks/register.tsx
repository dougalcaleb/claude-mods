import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Window } from '../types'

// The latest rate-limit windows the API reported (five_hour, seven_day, ...).
const limits = atom({ plugin: 'usage', key: 'limits' } as const, [] as Window[])

const LABELS: Record<string, string> = { five_hour: 'Session', seven_day: 'Week', spend_limit: 'Spend' }
const ORDER = ['five_hour', 'seven_day', 'spend_limit']
const CELLS = 8 // bar width in characters

const rank = (kind: string) => {
  const i = ORDER.indexOf(kind)
  return i === -1 ? ORDER.length : i
}

const toWindows = (raw: readonly Window[]): Window[] =>
  raw
    .map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt }))
    .sort((a, b) => rank(a.kind) - rank(b.kind))

// Colour of the percentage text: green with plenty left, yellow from 70%, red
// from 90%. The bar itself is always Claude orange.
const color = (pct: number) => (pct >= 90 ? 'error' : pct >= 70 ? 'warning' : 'success')

// Filled cells; any usage above 0 shows at least one cell.
const filledCells = (pct: number) => (pct <= 0 ? 0 : Math.max(1, Math.round((pct / 100) * CELLS)))

// Short reset time: "3p" / "3:30p" when it is today, else the weekday ("Sat").
const formatReset = (iso: string | undefined): string | undefined => {
  if (!iso) return undefined
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return undefined
  if (at.toDateString() !== new Date().toDateString()) {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]
  }
  const h = at.getHours()
  const m = at.getMinutes()
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'p' : 'a'}`
}

export const register: Register = on => {
  // Seed from whatever the engine already knows (e.g. after a reload).
  on('session.start', async ($, e, next) => {
    const { rateLimits } = await $.session.usage()
    if (rateLimits.length > 0) await update($, limits, () => toWindows(rateLimits))
    return next(e)
  })

  // Fires after responses when a window moves a whole point.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, limits, () => toWindows(e.rateLimits))
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const windows = await read($, limits)
    const { Box, Text } = $.ui.resolve(e)

    if (windows.length === 0) {
      return (
        <Box>
          <Text dimColor>Usage: waiting…</Text>
        </Box>
      )
    }

    // Text only, on purpose. The VS Code extension puts its "From the usage
    // plugin" label beside the band only when the band is "one row": just Text,
    // Buttons, Links and row Boxes without width/height/minHeight/vertical
    // margin or padding/justifyContent/flexGrow. Any Svg (bars or rings) fails
    // that test and moves the label above. So the bar is drawn with thin line
    // characters: the used part coloured, the rest dim.
    return (
      <Box flexDirection="row" columnGap={2} flexShrink={1} overflow="hidden">
        {windows.map(w => {
          const pct = Math.max(0, Math.min(100, w.percentUsed))
          const filled = filledCells(pct)
          const reset = formatReset(w.resetsAt)
          return (
            <Box key={w.kind} flexDirection="row" columnGap={1} flexShrink={0}>
              <Text dimColor>{LABELS[w.kind] ?? w.kind}</Text>
              <Text>
                <Text color="claude">{'━'.repeat(filled)}</Text>
                <Text dimColor>{'━'.repeat(CELLS - filled)}</Text>
              </Text>
              <Text color={color(pct)}>{`${Math.round(w.percentUsed)}%`}</Text>
              {reset ? <Text dimColor>{`· ${reset}`}</Text> : null}
            </Box>
          )
        })}
      </Box>
    )
  })
}
