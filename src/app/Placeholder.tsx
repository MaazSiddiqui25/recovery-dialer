import { EmptyState } from '../shared/components'

export function Placeholder({ title, message }: { title: string; message?: string }) {
  return <EmptyState title={title} message={message} />
}