// Helpers for the Chairman's screens.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../core/api'
import { proofUrl } from '../../ui/proofUrl'

export const PROOF = '/chairman/proof'
export const lc = (v) => String(v).toLowerCase()

/** Loads one Chairman endpoint; { data, error }. */
export function useData(path) {
  const [state, setState] = useState({ path: '', data: null, error: '' })
  useEffect(() => {
    let on = true
    api(path).then((data) => on && setState({ path, data, error: '' })).catch((e) => on && setState({ path, data: null, error: e.message }))
    return () => { on = false }
  }, [path])
  return state.path === path ? state : { data: null, error: '' }
}

/** Opens the table behind a figure (used by the charts). */
export function useProof() {
  const nav = useNavigate()
  return (params, n) => nav(proofUrl(PROOF, params, n))
}
