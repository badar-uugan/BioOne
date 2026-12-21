import { useSession } from '../../b1pay/data/accounts'
import { useB1attendSession } from '../../b1attend/data/auth'

export type Person = { id?: string; name: string; email: string; services: string[] }
/** The signed-in BioOne account (one sign-in for every product). A teacher demo session is not an account, so it never counts. */
export function usePerson(): Person | null {
  const pay = useSession()
  const attend = useB1attendSession()
  if (pay) return { id: pay.account.id, name: pay.account.name, email: pay.account.email, services: pay.account.services }
  if (attend && !(attend.mode === 'demo' && attend.role === 'teacher')) return { id: attend.userId, name: attend.name, email: attend.email, services: attend.b1attendActive ? ['b1attend'] : [] }
  return null
}
