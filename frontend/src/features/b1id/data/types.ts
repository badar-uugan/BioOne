// B1ID attendance types. Data comes from the BioOne backend (/api/b1id/*); nothing here is mocked.
export type Status = 'present' | 'late' | 'absent' | 'excused'
export type DisplayStatus = Status | 'waiting'
export type Method = 'palm' | 'face' | 'manual'
export type Modality = 'palm' | 'face'
export const LATE_AFTER_MINUTES = 10

export type AttendanceRecord = { status: Status; method: Method; at: number; edited?: boolean }
/** records are keyed by backend user id. */
export type ClassSession = { id: string; openedAt: number; closedAt?: number; records: Record<string, AttendanceRecord> }

export type CourseSummary = {
  id: string; code: string; title: string; room: string; schedule: string
  joinCode?: string; students?: number; teacher?: string; openSession: string | null
}
export type RosterStudent = { userId: string; name: string; studentId: string | null; program: string | null; palm: boolean; face: boolean }
export type CourseDetail = {
  id: string; code: string; title: string; room: string; schedule: string
  joinCode?: string; lateAfterMinutes: number
  sessions: ClassSession[]; students: RosterStudent[]
}

export function statusOf(session: ClassSession | undefined, userId: string): DisplayStatus {
  const record = session?.records[userId]
  if (record) return record.status
  return session?.closedAt ? 'absent' : 'waiting'
}

export function summarize(session: ClassSession | undefined, userIds: string[]) {
  const counts: Record<DisplayStatus, number> = { present: 0, late: 0, absent: 0, excused: 0, waiting: 0 }
  userIds.forEach(id => { counts[statusOf(session, id)] += 1 })
  return { counts, attended: counts.present + counts.late, total: userIds.length }
}
