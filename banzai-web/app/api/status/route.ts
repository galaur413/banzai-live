import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getOfficialWeather } from '@/lib/weather';

const REPORT_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours

export async function GET() {
  try {
    // 1. Get Official Weather Sanity Check
    const weather = await getOfficialWeather();
    
    // 2. Get Recent Reports
    const now = Date.now();
    const since = now - REPORT_WINDOW_MS;
    
    const res = await db.query('SELECT * FROM reports WHERE timestamp > $1 ORDER BY timestamp DESC', [since]);
    const reports = res.rows as any[];

    // 3. Calculate "Skateability" Score
    let totalWeight = 0;
    let wetScore = 0;
    
    // Logic: 0 = Dry, 1 = Wet.
    // If weighted average > 0.5, it's wet.
    
    const statusValues: Record<string, number> = {
      'DRY': 0,
      'DAMP': 0.4,
      'WET': 0.8,
      'PUDDLES': 1.0
    };

    reports.forEach(report => {
      // Time Decay: Cubic decay to prioritize recent reports
      // 15 mins ago = 0.82 weight
      // 60 mins ago = 0.12 weight (vs 0.5 linear)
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
      // Heuristic confidence based on total weight (more reports = higher confidence)
      // Cap at 95% purely from user reports.
      displayConfidence = Math.min(0.95, totalWeight / 3); 
    }

    // Determine Status Label
    if (averageWetness < 0.2) finalStatus = 'DRY';
    else if (averageWetness < 0.6) finalStatus = 'DAMP';
    else finalStatus = 'SOAKED';

    // Override with Official Weather if it's currently pouring
    if (weather?.isRaining) {
      finalStatus = 'SOAKED';
      displayConfidence = 0.99; // Trust the weatherman if it's actively raining
    }

    // Fallback if no data at all
    if (totalWeight === 0 && !weather?.isRaining) {
      finalStatus = 'UNKNOWN';
      displayConfidence = 0;
    }

    return NextResponse.json({
      status: finalStatus,
      confidence: Math.round(displayConfidence * 100),
      reportCount: reports.length,
      officialWeather: weather,
      latestReport: reports[0] || null
    });

  } catch (error) {
    console.error('Error fetching status:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
