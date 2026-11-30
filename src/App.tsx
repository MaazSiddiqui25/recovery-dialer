import { Badge, Button, Card, EmptyState, Spinner } from './shared/components'

export default function App() {
  return (
    <main className="min-h-screen space-y-4 bg-slate-100 p-4">
      <Card className="space-y-3">
        <h1 className="text-xl font-bold text-slate-800">Component test</h1>
        <div className="flex flex-wrap gap-2">
          <Badge>neutral</Badge>
          <Badge tone="green">paid</Badge>
          <Badge tone="red">blocked</Badge>
          <Badge tone="amber">promised</Badge>
          <Badge tone="blue">callback</Badge>
        </div>
        <Button fullWidth>Primary</Button>
        <Button variant="secondary" fullWidth>Secondary</Button>
        <Button variant="danger" fullWidth>Danger</Button>
        <Button loading fullWidth>Saving</Button>
        <Spinner className="h-8 w-8 text-emerald-600" />
      </Card>
      <Card>
        <EmptyState title="No calls due" message="You're all caught up." action={<Button variant="secondary">Refresh</Button>} />
      </Card>
    </main>
  )
}