import { useState } from 'react';
import type { DocSection } from '../api/client';

interface DocsViewProps {
  docs: DocSection[];
}

export function DocsView({ docs }: DocsViewProps) {
  const [activeId, setActiveId] = useState<string>(docs[0]?.id || 'overview');
  const active = docs.find((d) => d.id === activeId) || docs[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight">Documentation & Troubleshooting</h1>
        <p className="text-sm text-slate-400 mt-1">Setup guides, security architecture, API endpoints, and signing instructions.</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-xl bg-[#0F1629] border border-slate-800/80 divide-y divide-slate-800/70 self-start">
          {docs.map((doc) => {
            const isSelected = active?.id === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setActiveId(doc.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-blue-500/12 text-blue-200' : 'text-slate-300 hover:bg-slate-800/40'
                }`}
              >
                <p className="text-sm font-medium">{doc.title}</p>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">{doc.filename}</p>
              </button>
            );
          })}
        </div>

        <article className="lg:col-span-8 rounded-xl bg-[#0F1629] border border-slate-800/80 p-6 space-y-4">
          {active ? (
            <>
              <div className="border-b border-slate-800/80 pb-3">
                <p className="font-mono text-xs text-violet-400">{active.filename}</p>
                <h2 className="font-display text-xl font-semibold text-slate-100 mt-1">{active.title}</h2>
                <p className="text-xs text-slate-400 mt-1">{active.summary}</p>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-slate-200">
                {active.content}
              </pre>
            </>
          ) : (
            <p className="text-sm text-slate-400">Loading documentation…</p>
          )}
        </article>
      </div>
    </div>
  );
}
