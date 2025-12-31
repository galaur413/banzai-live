'use client';

import { useState, useEffect } from 'react';
import axios from 'axios';
import { StatusBanner, VisualProof } from '@/components/StatusIndicator';
import { ReportModal } from '@/components/ReportModal';
import { Plus } from 'lucide-react';

export default function Home() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/status');
      setData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    // Refresh every minute
    const interval = setInterval(fetchStatus, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <main className="min-h-screen bg-black text-zinc-100 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      
      {/* Background Decor */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-zinc-800/20 via-black to-black -z-10" />

      <div className="w-full max-w-md space-y-6 relative z-10 py-10">
        <header className="text-center space-y-2">
          <h1 className="text-3xl font-black tracking-tighter italic uppercase text-zinc-500">
            Banzai <span className="text-white">Live</span>
          </h1>
          <p className="text-xs font-mono text-zinc-500 uppercase tracking-widest">
            Haleiwa, HI
          </p>
        </header>

        <StatusBanner 
          status={data?.status || 'UNKNOWN'} 
          confidence={data?.confidence || 0}
          reportCount={data?.reportCount || 0}
          loading={loading}
          latestReport={data?.latestReport}
        />

        <button 
          onClick={() => setShowModal(true)}
          className="w-full py-5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-2xl shadow-xl shadow-blue-900/20 flex items-center justify-center gap-2 transition-all active:scale-95 text-lg tracking-tight"
        >
          <Plus size={24} strokeWidth={3} />
          REPORT CONDITIONS
        </button>

        <VisualProof latestReport={data?.latestReport} />

        <footer className="text-center text-zinc-700 text-[10px] uppercase tracking-[0.2em] py-8 font-mono space-y-4">
          <div className="space-y-1">
            <p>Questions, issues, or ideas?</p>
            <a href="mailto:hello@banzailive.com" className="text-zinc-500 hover:text-zinc-300 transition-colors lowercase font-bold">
              hello@banzailive.com
            </a>
          </div>
          <p>Community driven.</p>
        </footer>
      </div>

      {showModal && (
        <ReportModal 
          onClose={() => setShowModal(false)} 
          onReportSuccess={() => {
            fetchStatus();
          }} 
        />
      )}
    </main>
  );
}