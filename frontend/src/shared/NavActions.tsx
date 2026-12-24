import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, GraduationCap, House, Plus, HeartPulse, LogOut, ShieldCheck, TicketCheck, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Glass, Sheet } from 'glisse'
import 'glisse/styles.css'
import { useLanguage } from '../app/language'
import { signOut, useSession } from '../features/b1pay/data/accounts'
import { useB1attendSession } from '../features/b1attend/data/auth'
import { HubOnboarding } from './HubOnboarding'
import './product-navbar.css'

const phone = '(max-width: 700px)'
function useIsPhone() {
  return useSyncExternalStore(
    (notify) => { const q = window.matchMedia(phone); q.addEventListener('change', notify); return () => q.removeEventListener('change', notify) },
    () => window.matchMedia(phone).matches,
    () => false,
  )
}

type Panel = 'hub' | 'profile' | null

/**
 * The round buttons in one sheet of Glisse liquid glass: optionally the language, the solutions this account has (one sign-in, no
 * second login) and the account. The solutions and account panels are a card of Glisse glass under their button on a wide screen
 * and a Glisse bottom Sheet on a phone, with the same content. `current` marks the product the page belongs to; the home bar has none.
 */
export function NavActions({ current, showLanguage = true }: { current?: 'b1pay' | 'b1attend' | 'b1pass' | 'b1care'; showLanguage?: boolean }) {
  const { language, setLanguage, t } = useLanguage()
  const navigate = useNavigate()
  const paySession = useSession()
  const attendSession = useB1attendSession()
  const services = [...(paySession?.account.services ?? []), ...(attendSession?.mode === 'api' && attendSession.b1attendActive ? ['b1attend'] : [])]
  const person = paySession?.account ?? (attendSession?.mode === 'api' && attendSession.role === 'student' ? { name: attendSession.name, email: attendSession.email } : null)
  const photo = (paySession?.account.avatar ?? (attendSession?.mode === 'api' ? attendSession.avatar : null)) || null
  const initials = (person?.name ?? '').split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()

  const isPhone = useIsPhone()
  const [panel, setPanel] = useState<Panel>(null)
  // The card stays mounted a moment after it closes so it can shrink back into its button.
  const [mounted, setMounted] = useState<Panel>(null)
  const show = (next: Panel) => {
    setPanel(next)
    if (next) setMounted(next)
  }
  const anchor = useRef<HTMLDivElement>(null)
  const hubButton = useRef<HTMLButtonElement>(null)
  const userId = paySession?.account.id ?? (attendSession?.mode === 'api' ? attendSession.userId ?? null : null)
  const close = () => show(null)
  const go = (path: string) => { close(); navigate(path) }

  // A wide screen's card closes on a press outside it and on Escape; the Sheet does both itself.
  useEffect(() => {
    if (!panel || isPhone) return
    const onDown = (event: PointerEvent) => { if (!anchor.current?.contains(event.target as Node)) setPanel(null) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPanel(null) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [panel, isPhone])

  // The hub lists only the solutions this account has; the rest are added from the profile.
  const tile = (id: string, name: string, text: string, icon: ReactNode, hue: string, path: string) => {
    if (!services.includes(id as never)) return null
    return (
      <button key={id} type="button" className="product-sheet-tile" style={{ '--tile-hue': hue } as CSSProperties}
        aria-current={id === current ? 'page' : undefined} onClick={() => go(path)}>
        <span className="product-sheet-icon" aria-hidden="true">{icon}</span>
        {id === current && <Check size={14} className="product-sheet-lock" aria-label={t('Current')} />}
        <strong>{name}</strong>
        <small>{text}</small>
      </button>
    )
  }
  const hub = (
    <>
      <div className="product-sheet-grid">
        {tile('b1pay', 'B1Pay', t('Payment'), <Wallet size={22} />, '#6c9cff', '/b1pay/dashboard')}
        {tile('b1pass', 'B1Pass', t('Tickets'), <TicketCheck size={22} />, '#f0c04a', '/b1pass/dashboard')}
        {tile('b1attend', 'B1Attend', t('Class attendance'), <GraduationCap size={22} />, '#46d193', '/b1attend/dashboard')}
        {tile('b1care', 'B1Care', t('Health'), <HeartPulse size={22} />, '#f0646f', '/b1care/dashboard')}
      </div>
      <button type="button" className="product-sheet-add" onClick={() => go('/profile#services')}><Plus size={16} aria-hidden="true" />{t('Add a solution')}</button>
      {isPhone && <button type="button" className="product-sheet-home" onClick={() => go('/')}><House size={18} aria-hidden="true" />{t('BioOne home')}</button>}
      <p className="product-sheet-foot">{t('One account. Many solutions.')}</p>
    </>
  )

  const row = (icon: ReactNode, label: string, onClick: () => void, opts: { disabled?: boolean; note?: string; destructive?: boolean } = {}) => (
    <button type="button" className="product-pop-row" data-destructive={opts.destructive ? '' : undefined} disabled={opts.disabled} onClick={onClick}>
      {icon}<span>{label}</span>
      {opts.note ? <small>{opts.note}</small> : !opts.destructive && <ChevronRight size={16} aria-hidden="true" />}
    </button>
  )
  const profile = person && (
    <div className="product-pop-profile">
      <div className="product-pop-person">
        <span className="product-nav-avatar" aria-hidden="true">{photo ? <img className="product-nav-photo" src={photo} alt="" /> : initials || '·'}</span>
        <span className="product-nav-stack"><strong>{person.name}</strong><small>BioOne Account</small></span>
      </div>
      <Button className="product-pop-manage" onClick={() => go('/profile')}>{t('Manage account')}<ArrowUpRight size={16} aria-hidden="true" /></Button>
      <div className="product-pop-rows">
        {row(<ShieldCheck size={18} />, t('Biometrics and security'), () => go('/profile/biometrics'))}
      </div>
      <div className="product-pop-rows">
        {row(<LogOut size={18} />, t('Sign out'), () => { close(); void signOut(); navigate('/') }, { destructive: true })}
      </div>
    </div>
  )

  const toggle = (next: Exclude<Panel, null>) => show(panel === next ? null : next)
  const popover = (id: Exclude<Panel, null>, title: string, content: ReactNode) => (
    isPhone ? (
      <Sheet open={panel === id} onOpenChange={(open) => !open && close()} title={id === 'hub' ? title : undefined} aria-label={title} closeButton>
        {content}
      </Sheet>
    ) : mounted === id && (
      <Glass className="product-pop" role="dialog" aria-label={title} data-panel={id} data-state={panel === id ? 'open' : 'closed'}
        onAnimationEnd={() => { if (panel !== id) setMounted(null) }}>
        {id === 'hub' && <div className="product-pop-title"><strong>{title}</strong></div>}
        {content}
      </Glass>
    )
  )

  return (
    <div className="product-nav-anchor" ref={anchor}>
      <Glass className="product-nav-group">
        {showLanguage && (
          <Button aria-label={language === 'mn' ? 'EN · Англи хэл рүү солих' : 'МН · Switch to Mongolian'}
            onClick={() => setLanguage(language === 'mn' ? 'en' : 'mn')}>{language === 'mn' ? 'EN' : 'МН'}</Button>
        )}
        {!current && <button type="button" className="product-nav-hubtext" tabIndex={-1} aria-hidden="true" onClick={() => toggle('hub')}>BioOne Hub</button>}
        <Button ref={hubButton} aria-label={t('BioOne Solutions')} aria-haspopup="dialog" aria-expanded={panel === 'hub'} onClick={() => toggle('hub')}><GridIcon /></Button>
        {person && (
          <Button aria-label={`${t('Account')}: ${person.name}`} aria-haspopup="dialog" aria-expanded={panel === 'profile'} onClick={() => toggle('profile')}>
            {photo ? <img className="product-nav-photo" src={photo} alt="" /> : <span className="product-nav-initials">{initials || '·'}</span>}
          </Button>
        )}
      </Glass>
      {popover('hub', 'BioOne Ecosystem', hub)}
      {!current && <HubOnboarding userId={userId} target={hubButton} isPhone={isPhone} onOpenHub={() => show('hub')} />}
      {profile && popover('profile', t('Account'), profile)}
    </div>
  )
}

function GridIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </svg>
  )
}
