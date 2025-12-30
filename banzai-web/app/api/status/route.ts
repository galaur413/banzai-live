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
      'DAMP': 0.4,
      'WET': 0.8,
      'PUDDLES': 1.0
    };

    reports.forEach(report => {
      // Time Decay: Cubic decay to prioritize recent reports
      const age = now - report.timestamp;
      const normalizedAge = Math.min(1, age / REPORT_WINDOW_MS);
      const decay = Math.pow(1 - normalizedAge, 3);
      
      let weight = report.confidence * decay;
      
      let val = statusValues[report.status] ?? 0.5;

      // AI OVERRIDE: If AI detected wetness, boost the wetness value and weight
      if (report.ai_wet_detected === 1) {
        val = Math.max(val, 0.9); // Force high wetness if AI saw puddles
        weight *= 1.5; // Trust AI-verified wetness more
      }
      
      wetScore += val * weight;
      totalWeight += weight;
    });

    let finalStatus = 'UNKNOWN';
    let displayConfidence = 0;

    // Normalize score
    let averageWetness = 0;
    if (totalWeight > 0) {
      averageWetness = wetScore / totalWeight;
      displayConfidence = Math.min(0.95, totalWeight / 3); 
    }

    // Determine Status Label
    if (totalWeight > 0) {
      if (averageWetness < 0.2) finalStatus = 'DRY';
      else if (averageWetness < 0.6) finalStatus = 'DAMP';
      else finalStatus = 'SOAKED';
    }

    // Fallback if no recent data, check for stale data
    let isStale = false;
    if (totalWeight === 0 && latestReport) {
       const val = statusValues[latestReport.status] ?? 0.5;
       if (val < 0.2) finalStatus = 'DRY';
       else if (val < 0.6) finalStatus = 'DAMP';
       else finalStatus = 'SOAKED';
       
       displayConfidence = 0.05; // 5% confidence for stale data
       isStale = true;
    } else if (totalWeight === 0) {
      finalStatus = 'UNKNOWN';
      displayConfidence = 0;
    }

    return NextResponse.json({
      status: finalStatus,
      confidence: Math.round(displayConfidence * 100),
      reportCount: reports.length,
      latestReport: latestReport,
      isStale
    });

  } catch (error) {
    console.error('Error fetching status:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
