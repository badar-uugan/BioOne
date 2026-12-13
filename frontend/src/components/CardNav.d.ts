import type { CSSProperties, ElementType, MouseEvent, ReactElement, ReactNode } from 'react'

export interface CardNavLink {
  label: string
  /** Rich content shown instead of `label` (the plain label stays the accessible fallback). */
  content?: ReactNode
  href?: string
  ariaLabel?: string
  active?: boolean
}

export interface CardNavItem {
  label: string
  description?: string
  bgColor?: string
  className?: string
  textColor?: string
  links: CardNavLink[]
  /** Custom content in place of the list of links (used by the phone menu). */
  node?: ReactNode
  /** Hide the card's label and description. */
  hideHead?: boolean
}

export interface CardNavCta {
  label: string
  href?: string
  onClick?: (event: MouseEvent<HTMLElement>) => void
}

export interface CardNavProps {
  items?: CardNavItem[]
  logo?: string | ReactNode
  logoAlt?: string
  logoHref?: string
  cta?: CardNavCta
  theme?: 'dark' | 'light'
  surface?: 'glass' | 'solid'
  openOn?: 'click' | 'hover'
  cardEffect?: 'rise' | 'unfold' | 'fade'
  stagger?: number
  bounce?: number
  speed?: number
  cardHeight?: number
  maxWidth?: number
  accentColor?: string
  menuLabel?: boolean
  menuText?: string
  closeText?: string
  openMenuLabel?: string
  closeMenuLabel?: string
  utility?: ReactNode
  footer?: ReactNode
  /** Replaces the register button row at the bottom of the open menu on narrow screens. */
  menuActions?: ReactNode
  /** Force (true) or forbid (false) the narrow layout instead of measuring the width. */
  forceNarrow?: boolean
  intro?: boolean
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  linkComponent?: ElementType
  onLinkClick?: (link: CardNavLink, item: CardNavItem, event: MouseEvent<HTMLElement>) => void
  ariaLabel?: string
  className?: string
  style?: CSSProperties
}

export default function CardNav(props: CardNavProps): ReactElement
