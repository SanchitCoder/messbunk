import { DemoClockPanel } from '../components/DemoClock';

function Frame({ title, src, className }: { title: string; src: string; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-1.5 px-1 text-xs font-bold uppercase tracking-widest text-ink-3">{title}</div>
      <iframe title={title} src={src} className="h-[860px] w-full rounded-3xl border border-ink/10 bg-cream shadow-card" />
    </div>
  );
}

export default function SplitPage() {
  return (
    <main className="mx-auto max-w-[1700px] space-y-4 px-4 py-5">
      <div className="mx-auto max-w-[900px]">
        <DemoClockPanel />
      </div>
      <p className="text-center text-sm text-ink-3">All four role screens poll the same backend every 3 s, so every action shows up everywhere.</p>
      <div className="grid gap-4 xl:grid-cols-[430px_minmax(0,1fr)_minmax(0,1fr)]">
        <Frame title="Student" src="/student?embed=1" />
        <Frame title="Restaurant" src="/restaurant?embed=1" />
        <Frame title="Rider" src="/rider?embed=1" />
      </div>
      <Frame title="Ops (Swiggy)" src="/ops?embed=1" />
    </main>
  );
}
