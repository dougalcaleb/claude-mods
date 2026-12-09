import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Window } from '../types'

// The latest rate-limit windows the API reported (five_hour, seven_day, ...).
const limits = atom({ plugin: 'usage', key: 'limits' } as const, [] as Window[])

const LABELS: Record<string, string> = { five_hour: 'Session', seven_day: 'Week', spend_limit: 'Spend' }
const ORDER = ['five_hour', 'seven_day', 'spend_limit']
const CELLS = 10 // text-bar width, used only where Svg is unavailable (terminal)

// SVG bar geometry in CSS pixels. The SVG is drawn as a fixed-size image, so its
// colours are fixed hex values chosen to read on both light and dark themes.
const BAR_W = 120
const BAR_H = 8
const HEX = { success: '#3fb950', warning: '#d29922', error: '#f85149' } as const

const rank = (kind: string) => {
  const i = ORDER.indexOf(kind)
  return i === -1 ? ORDER.length : i
}

const toWindows = (raw: readonly Window[]): Window[] =>
  raw
    .map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt }))
    .sort((a, b) => rank(a.kind) - rank(b.kind))

const color = (pct: number) => (pct >= 90 ? 'error' : pct >= 70 ? 'warning' : 'success')

const barSvg = (pct: number) => {
  const r = BAR_H / 2
  const w = pct <= 0 ? 0 : Math.max(BAR_H, (pct / 100) * BAR_W) // keep a visible rounded cap
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${BAR_W}" height="${BAR_H}" viewBox="0 0 ${BAR_W} ${BAR_H}">` +
    `<rect width="${BAR_W}" height="${BAR_H}" rx="${r}" fill="#8b949e" fill-opacity="0.3"/>` +
    (w > 0 ? `<rect width="${w.toFixed(1)}" height="${BAR_H}" rx="${r}" fill="${HEX[color(pct)]}"/>` : '') +
    `</svg>`
  )
}

const textBar = (pct: number) => {
  const filled = Math.round((pct / 100) * CELLS)
  return '█'.repeat(filled) + '░'.repeat(CELLS - filled)
}

// "3:40 pm" when the reset is today, else "Fri 3:40 pm".
const formatReset = (iso: string | undefined): string | undefined => {
  if (!iso) return undefined
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return undefined
  const h = at.getHours()
  const time = `${h % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
  if (at.toDateString() === new Date().toDateString()) return time
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]} ${time}`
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

    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const Svg = 'Svg' in ui ? ui.Svg : undefined // every surface but the terminal

    if (windows.length === 0) {
      return (
        <Box>
          <Text dimColor>Usage: waiting for first response…</Text>
        </Box>
      )
    }

    // width 100% + overflow hidden: never wider than the panel, so the fixed-width
    // SVG can't push the prompt box sideways. Only columns get a gap, so a narrow
    // window wraps to tightly stacked lines instead of widely spaced ones.
    return (
      <Box flexDirection="row" flexWrap="wrap" columnGap={3} rowGap={0} width="100%" overflow="hidden">
        {windows.map(w => {
          const pct = Math.max(0, Math.min(100, w.percentUsed))
          const shown = `${Math.round(w.percentUsed)}%`
          const label = LABELS[w.kind] ?? w.kind
          const reset = formatReset(w.resetsAt)
          return (
            <Box key={w.kind} flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={0} alignItems="center">
              <Text dimColor>{label}</Text>
              {Svg ? (
                <Svg source={barSvg(pct)} alt={`${label} ${shown} used`} width={BAR_W} height={BAR_H} />
              ) : (
                <Text color={color(pct)}>{textBar(pct)}</Text>
              )}
              <Text color={color(pct)}>{shown}</Text>
              {reset ? <Text dimColor>{`resets ${reset}`}</Text> : null}
            </Box>
          )
        })}
      </Box>
    )
  })
}
