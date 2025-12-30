import { NextResponse } from 'next/server';
import db from '@/lib/db';

const REPORT_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours

export async function GET() {
  try {
    // 1. Get Recent Reports
    const now = Date.now();
    const since = now - REPORT_WINDOW_MS;
    
    const res = await db.query('SELECT * FROM reports WHERE timestamp > $1 ORDER BY timestamp DESC', [since]);
    const reports = res.rows as any[];

    // 1.5 Get the single latest report regardless of time (for stale visual proof)
    const latestRes = await db.query('SELECT * FROM reports ORDER BY timestamp DESC LIMIT 1');
    const latestReport = latestRes.rows[0] || null;

    // 2. Calculate "Skateability" Score
    let totalWeight = 0;
    let wetScore = 0;
    
    // Logic: 0 = Dry, 1 = Wet.
    const statusValues: Record<string, number> = {
      'DRY': 0,
      'RAINING': 0.4,
      'WET': 0.8,
      'PUDDLES': 1.0
    };
---
    // Determine Status Label
    if (averageWetness < 0.2) finalStatus = 'DRY';
    else if (averageWetness < 0.6) finalStatus = 'RAINING';
    else finalStatus = 'SOAKED';

    // Fallback if no data at all
    if (totalWeight === 0) {
      finalStatus = 'UNKNOWN';
      displayConfidence = 0;
    }

    return NextResponse.json({
      status: finalStatus,
      confidence: Math.round(displayConfidence * 100),
      reportCount: reports.length,
      latestReport: latestReport
    });

  } catch (error) {
    console.error('Error fetching status:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
