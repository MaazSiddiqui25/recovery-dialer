import type { HTMLAttributes } from 'react'

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 ${className}`} />
}