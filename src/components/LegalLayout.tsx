import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

interface LegalLayoutProps {
  title: string;
  updated: string;
  children: ReactNode;
}

/** Shared shell for the legal pages — dark theme, readable measure. */
export default function LegalLayout({ title, updated, children }: LegalLayoutProps) {
  useDocumentTitle(`${title} — HeatStory`);
  return (
    <div className="min-h-screen bg-[#0a0a0f] text-ivory-100">
      <header className="border-b border-ivory-200/10">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <span className="font-display text-lg font-bold">
              Heat<span className="text-amber-500">Story</span>
            </span>
          </Link>
          <Link to="/app" className="font-body text-sm text-ivory-200/60 hover:text-amber-400 transition-colors">
            Open the globe →
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="font-display text-3xl font-bold mb-2">{title}</h1>
        <p className="font-body text-xs text-ivory-200/40 mb-10">Last updated: {updated}</p>
        <div className="space-y-8 font-body text-sm leading-relaxed text-ivory-200/70 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ivory-100 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_a]:text-amber-400 [&_a]:hover:text-amber-300">
          {children}
        </div>

        <div className="mt-14 pt-6 border-t border-ivory-200/10 flex gap-6">
          <Link to="/privacy" className="font-body text-xs text-ivory-200/40 hover:text-amber-400 transition-colors">Privacy policy</Link>
          <Link to="/terms" className="font-body text-xs text-ivory-200/40 hover:text-amber-400 transition-colors">Terms of service</Link>
        </div>
      </main>
    </div>
  );
}
