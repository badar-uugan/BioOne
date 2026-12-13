import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { eventOf, passStatus, usePassState } from '../data/store'
import type { PassContext } from './PassShell'

export const usePassContext = () => useOutletContext<PassContext>()

/** The signed-in person's own passes and gate activity (the server returns only their own). */
export function useMine() {
  const state = usePassState()
  const passes = [...state.passes].sort((a, b) => b.boughtAt - a.boughtAt)
  const ids = new Set(passes.map(pass => pass.id))
  const activity = state.entries.filter(entry => entry.passId && ids.has(entry.passId))
  const [now] = useState(() => Date.now())
  const active = passes.filter(pass => passStatus(pass, now) === 'active')
  const upcoming = passes.filter(pass => passStatus(pass, now) === 'upcoming')
  const memberships = passes.filter(pass => eventOf(state, pass.eventId)?.kind === 'membership' && ['active', 'upcoming'].includes(passStatus(pass, now)))
  return { state, passes, active, upcoming, memberships, activity }
}
