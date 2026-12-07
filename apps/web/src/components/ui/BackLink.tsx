import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './Icon'

/** Legătura „înapoi” de deasupra titlului paginii, cu săgeata desenată (numele accesibil e doar textul). */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="back">
      <Icon name="back" size={16} strokeWidth={2.2} />
      {children}
    </Link>
  )
}
