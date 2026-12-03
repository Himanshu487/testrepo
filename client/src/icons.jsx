import React from 'react'

function makeIcon(label) {
  return function Icon({ size = 18, strokeWidth = 1.8, ...props }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-label={label} {...props}>
      <circle cx="12" cy="12" r="8.5" opacity=".22" />
      <path d="M8.5 12h7M12 8.5v7" />
    </svg>
  }
}

export const Activity = makeIcon('Activity')
export const ArrowUpRight = makeIcon('Arrow up right')
export const Bell = makeIcon('Bell')
export const BriefcaseBusiness = makeIcon('Briefcase')
export const CalendarDays = makeIcon('Calendar')
export const CheckCircle2 = makeIcon('Check')
export const ChevronDown = makeIcon('Chevron down')
export const ChevronRight = makeIcon('Chevron right')
export const CircleHelp = makeIcon('Help')
export const Clock3 = makeIcon('Clock')
export const FileText = makeIcon('File')
export const Gift = makeIcon('Gift')
export const HeartHandshake = makeIcon('Community')
export const LayoutDashboard = makeIcon('Dashboard')
export const Menu = makeIcon('Menu')
export const Plane = makeIcon('Plane')
export const Search = makeIcon('Search')
export const Settings = makeIcon('Settings')
export const ShieldCheck = makeIcon('Shield')
export const Sparkles = makeIcon('Sparkles')
export const Users = makeIcon('Users')
export const UsersRound = makeIcon('Users')
export const WalletCards = makeIcon('Wallet')
export const X = makeIcon('Close')

