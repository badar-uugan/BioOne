// B1Care client. Everything is read from and written to the backend (backend/app/b1care.py); the browser keeps nothing.
import { useCallback, useEffect, useRef, useState } from 'react'

export type Status = 'scheduled' | 'checked_in' | 'waiting' | 'in_consultation' | 'completed' | 'cancelled' | 'no_show'
export type Clinic = { id: string; name: string; address: string; image: string }
export type Doctor = { id: string; clinicId: string; name: string; specialtyEn: string; specialtyMn: string; room: string }
export type VisitType = { id: string; nameEn: string; nameMn: string; minutes: number; price: number; doctorIds: string[] }
export type Catalogue = { clinics: Clinic[]; doctors: Doctor[]; visitTypes: VisitType[]; horizonDays: number }
export type Appointment = {
  id: string; doctorId: string; clinicId: string; typeId: string; status: Status; complaint: string; queueNo: number | null; method: 'palm' | 'face' | 'manual' | null
  price: number; paymentRef: string | null; startsAt: number; endsAt: number; checkedInAt: number | null; completedAt: number | null
  doctorName: string; specialtyEn: string; specialtyMn: string; room: string; clinicName: string; typeEn: string; typeMn: string; recordId: string | null; patient: string
}
export type Slot = { startsAt: number; minutes: number; free: boolean }
export type Prescription = { id: string; medication: string; dosage: string; instructions: string }
export type MedicalRecord = {
  id: string; appointmentId: string; hospital: string; doctor: string; specialtyEn: string; specialtyMn: string; visitAt: number; createdAt: number
  typeEn: string; typeMn: string; complaint: string; diagnosis: string; notes: string; followup: string; prescriptions: Prescription[]
}
export type Profile = { bloodType: string | null; allergies: string | null; emergencyName: string | null; emergencyPhone: string | null; birthDate: string | null; checkinConsent: boolean }
export type Me = { name: string; profile: Profile; biometrics: { palm: boolean; face: boolean; member: boolean } }

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; status: number }

export async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<Result<T>> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? 'GET', credentials: 'same-origin',
      headers: init?.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, status: res.status, error: typeof data.detail === 'string' ? data.detail : `http_${res.status}` }
    return { ok: true, data: data as T }
  } catch { return { ok: false, status: 0, error: 'network' } }
}

export type Loaded<T> = { state: 'loading' } | { state: 'signed_out' } | { state: 'error'; error: string } | { state: 'ready'; data: T; reload: () => void }

/** Fetch `path` now, again when `every` ms pass (live queues) and when `reload()` is called. A 401 reads as signed out. */
export function useApi<T>(path: string | null, every = 0): Loaded<T> {
  const [value, setValue] = useState<{ path: string; result: Result<T> } | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick(n => n + 1), [])
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    if (!path) return
    const load = async () => { const result = await call<T>(path); if (live.current) setValue({ path, result }) }
    const first = setTimeout(() => void load(), 0)
    const timer = every ? setInterval(() => void load(), every) : undefined
    return () => { live.current = false; clearTimeout(first); if (timer) clearInterval(timer) }
  }, [path, every, tick])
  if (!path || !value || value.path !== path) return { state: 'loading' }
  if (value.result.ok) return { state: 'ready', data: value.result.data, reload }
  return value.result.status === 401 ? { state: 'signed_out' } : { state: 'error', error: value.result.error }
}

export const useCatalogue = () => useApi<Catalogue>('/api/b1care/catalogue')
