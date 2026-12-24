import { type ReactNode } from 'react'
export function Section({
  title,
  children,
  className = '',
  id,
}: {
  title?: string
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <section id={id} className={'panel ' + className}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  )
}
