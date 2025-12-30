import { cn } from "@/lib/utils";

interface StatusBannerProps {
  status: string;
  confidence: number;
  reportCount: number;
  loading: boolean;
  latestReport: any;
}

export function StatusBanner({ status, confidence, reportCount, loading, latestReport }: StatusBannerProps) {
  if (loading) {
    return (
      <div className="w-full h-64 flex items-center justify-center bg-zinc-900 rounded-3xl animate-pulse">
        <span className="text-zinc-500 font-mono italic">CALCULATING SHREDABILITY...</span>
      </div>
    );
  }

  const isStale = latestReport && (Date.now() - latestReport.timestamp > 2 * 60 * 60 * 1000);

  const getStatusConfig = (status: string) => {
    if (status === 'UNKNOWN' && isStale) {
       return { bg: 'bg-zinc-900', border: 'border-zinc-800', text: 'text-zinc-500', label: 'STALE', sub: 'NEEDS FRESH EYES' };
    }
    switch (status) {
      case 'DRY':
        return { bg: 'bg-emerald-500', border: 'border-emerald-400', text: 'text-emerald-950', label: 'BONE DRY', sub: 'GO SKATE!' };
      case 'DAMP':
        return { bg: 'bg-yellow-400', border: 'border-yellow-300', text: 'text-yellow-950', label: 'DAMP', sub: 'WATCH THE CORNERS' };
      case 'SOAKED':
      case 'WET':
      case 'PUDDLES':
        return { bg: 'bg-rose-600', border: 'border-rose-500', text: 'text-white', label: 'SOAKED', sub: 'DONT BOTHER' };
      default:
        return { bg: 'bg-zinc-800', border: 'border-zinc-700', text: 'text-zinc-300', label: 'NO DATA', sub: 'BE THE FIRST TO REPORT' };
    }
  };

  const config = getStatusConfig(status);

  return (
    <div className="space-y-4">
      <div className={cn("w-full flex flex-col items-center justify-center py-10 rounded-3xl shadow-xl transition-colors duration-500 border-4 relative overflow-hidden", config.bg, config.border)}>
        {isStale && (
           <div className="absolute top-0 right-0 bg-orange-500 text-black text-[10px] font-black px-3 py-1 uppercase tracking-tighter rounded-bl-lg">
             Stale
           </div>
        )}
        <h1 className={cn("text-6xl md:text-8xl font-black tracking-tighter italic text-center", config.text)}>
          {config.label}
        </h1>
        <p className={cn("text-xl md:text-2xl font-bold mt-2 uppercase tracking-tight opacity-90", config.text)}>
          {config.sub}
        </p>

        <div className={cn("mt-6 flex gap-3 text-[10px] font-mono font-bold uppercase tracking-wider opacity-75", config.text)}>
          <div className="bg-black/10 px-3 py-1 rounded-full border border-black/5">
            Confidence: {confidence}%
          </div>
          <div className="bg-black/10 px-3 py-1 rounded-full border border-black/5">
            Reports: {reportCount}
          </div>
        </div>
      </div>
    </div>
  );
}

export function VisualProof({ latestReport }: { latestReport: any }) {
  if (!latestReport?.photo_url) return null;

  const isStale = (Date.now() - latestReport.timestamp > 2 * 60 * 60 * 1000);

  const getRelativeTime = (timestamp: number) => {
    const diff = Date.now() - timestamp;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return 'long ago';
  };

  return (
    <div className="relative group w-full mt-8 space-y-3">
      <div className="flex items-center justify-between px-1">
        <div className={cn(
          "backdrop-blur-sm text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-widest shadow-sm flex items-center gap-2",
          isStale ? "bg-orange-500/10 text-orange-400 border-orange-500/20" : "bg-zinc-900/80 text-zinc-300 border-zinc-700"
        )}>
          <span>Latest Visual Proof</span>
          <span className={cn("w-1 h-1 rounded-full", isStale ? "bg-orange-500" : "bg-zinc-600")} />
          <span>{getRelativeTime(latestReport.timestamp)}</span>
          {isStale && <span className="ml-1 text-[8px] opacity-75">(STALE)</span>}
        </div>
        {latestReport.confidence < 0.5 && (
           <div className="flex items-center gap-1 text-[10px] font-bold text-orange-500 uppercase tracking-widest">
             <span className="w-2 h-2 bg-orange-500 rounded-full animate-pulse" />
             Low Confidence Report
           </div>
        )}
      </div>

      <div className="w-full rounded-2xl overflow-hidden border border-zinc-800 bg-black shadow-lg">
        <img 
          src={latestReport.photo_url} 
          alt="Latest condition proof" 
          className="w-full h-auto max-h-[500px] object-contain"
        />
      </div>

      {latestReport.reason && (
        <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-4">
           <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.2em] mb-1">Reporter's Note (AI Mismatch):</p>
           <p className="text-sm text-zinc-300 italic leading-relaxed">
             "{latestReport.reason}"
           </p>
        </div>
      )}
    </div>
  );
}


