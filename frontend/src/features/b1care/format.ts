import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import { mnDate } from '../../shared/mnDate'
import type { Status } from './data/api'

/** Dates in Ulaanbaatar time, in the visitor's language. */
export function useWhen() {
  const { language } = useLanguage()
  const locale = language === 'mn' ? 'mn-MN' : 'en-GB'
  const zone = 'Asia/Ulaanbaatar'
  const date = useCallback((ms: number) => language === 'mn' ? mnDate(ms, { zone, weekday: true })
    : new Date(ms).toLocaleDateString(locale, { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), [language, locale])
  const short = useCallback((ms: number) => language === 'mn' ? mnDate(ms, { zone, year: false })
    : new Date(ms).toLocaleDateString(locale, { timeZone: zone, day: 'numeric', month: 'short' }), [language, locale])
  const time = useCallback((ms: number) => new Date(ms).toLocaleTimeString(locale, { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }), [locale])
  return { date, short, time, both: (ms: number) => `${date(ms)} · ${time(ms)}` }
}

export const statusLabel: Record<Status, [string, string]> = {
  scheduled: ['Scheduled', 'Товлосон'], checked_in: ['Checked in', 'Бүртгүүлсэн'], waiting: ['Waiting', 'Хүлээж байна'],
  in_consultation: ['In consultation', 'Үзлэгт'], completed: ['Completed', 'Дууссан'], cancelled: ['Cancelled', 'Цуцлагдсан'], no_show: ['No show', 'Ирээгүй'],
}

/** Plain-language messages for the error codes the backend returns. */
export const errorText: Record<string, [string, string]> = {
  slot_taken: ['That time was just taken. Pick another.', 'Энэ цагийг дөнгөж авсан байна. Өөр цаг сонгоно уу.'],
  patient_busy: ['You already have a visit at that time.', 'Танд энэ цагт өөр үзлэг байна.'],
  not_a_slot: ['That is not a bookable time.', 'Энэ цаг захиалах боломжгүй.'],
  slot_in_past: ['That time has passed.', 'Энэ цаг өнгөрсөн байна.'],
  visit_type_not_offered: ['This doctor does not offer that visit type.', 'Энэ эмч тухайн төрлийн үзлэг хийхгүй.'],
  login_required: ['Sign in with your BioOne account first.', 'Эхлээд BioOne бүртгэлээрээ нэвтэрнэ үү.'],
  network: ['Cannot reach the BioOne backend.', 'BioOne backend-тэй холбогдож чадсангүй.'],
  cannot_cancel: ['Only a scheduled visit can be cancelled.', 'Зөвхөн товлосон үзлэгийг цуцалж болно.'],
  doctor_busy: ['This doctor already has a patient in consultation.', 'Эмч өөр өвчтөнтэй үзлэгт байна.'],
  not_waiting: ['This patient is not in the waiting queue.', 'Энэ өвчтөн хүлээлгийн дараалалд алга.'],
  diagnosis_required: ['Enter a diagnosis before finishing.', 'Дуусгахын өмнө онош оруулна уу.'],
  not_in_consultation: ['Start the consultation first.', 'Эхлээд үзлэгээ эхлүүлнэ үү.'],
}
export const explain = (code: string, tx: (en: string, mn: string) => string) => errorText[code] ? tx(...errorText[code]) : tx(`Something went wrong (${code}).`, `Алдаа гарлаа (${code}).`)
