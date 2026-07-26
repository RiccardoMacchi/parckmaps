import React, { useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { geocodingProvider, type GeocodingResult } from '@/services/parks/geocoding';
import { useTranslation } from '@/hooks/useTranslation';
import { useToastStore } from '@/store/toastStore';
import { cn } from '@/utils/cn';

// Ricerca città/zona/indirizzo. Il geocoding parte solo su submit
// esplicito (Enter o lente): rispetta la usage policy di Nominatim.
export const ParkSearchBar: React.FC<{
  onPick: (result: GeocodingResult) => void;
  className?: string;
}> = ({ onPick, className }) => {
  const { t } = useTranslation();
  const toast = useToastStore((s) => s.push);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const search = async () => {
    const q = query.trim();
    if (q.length < 2 || loading) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const found = await geocodingProvider.search(q, controller.signal);
      setResults(found);
      setOpen(true);
      if (found.length === 0) toast(t('parks.geocodeEmpty'), 'info');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        toast(t('parks.geocodeError'), 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('relative', className)}>
      <form
        className="card-elevated flex items-center gap-1 pl-3 pr-1"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Search size={16} className="shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('parks.searchPlaceholder')}
          className="h-10 w-full bg-transparent text-sm outline-none"
          aria-label={t('parks.searchPlaceholder')}
        />
        {query && (
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
            onClick={() => {
              setQuery('');
              setResults([]);
              setOpen(false);
            }}
            aria-label={t('common.close')}
          >
            <X size={15} />
          </button>
        )}
        <button
          type="submit"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand text-white disabled:opacity-50"
          disabled={loading || query.trim().length < 2}
          aria-label={t('common.search')}
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
        </button>
      </form>

      {open && results.length > 0 && (
        <div className="card-elevated absolute inset-x-0 top-12 z-20 max-h-64 overflow-y-auto py-1">
          {results.map((r, i) => (
            <button
              key={`${r.latitude},${r.longitude},${i}`}
              type="button"
              className="block w-full truncate px-3 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-ink-700"
              onClick={() => {
                onPick(r);
                setOpen(false);
                setQuery(r.label.split(',')[0]);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
