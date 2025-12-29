import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { calculateDistance, BANZAI_LAT, BANZAI_LON, GEOFENCE_RADIUS_MILES } from '@/lib/utils';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { status, latitude, longitude, userId, photoData, aiWetDetected, aiLabels, forceContradiction, contradictionReason } = body;

    if (!status || !latitude || !longitude) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Geofence Validation
    const distance = calculateDistance(latitude, longitude, BANZAI_LAT, BANZAI_LON);
    let confidence = 1.0;
    let isRemote = false;

    if (distance > GEOFENCE_RADIUS_MILES) {
      confidence = 0.2; // Higher than before but still low
      isRemote = true;
    }

    // Boost confidence if photo is present
    if (photoData) {
      confidence += 0.3;
    }
    
    // Penalize for contradiction
    if (forceContradiction) {
       confidence = 0.3; // Significantly lower confidence due to AI mismatch
    }
    
    // Cap confidence
    confidence = Math.min(1.0, confidence);

    // Postgres Insert
    await db.query(
      `INSERT INTO reports (status, latitude, longitude, timestamp, user_id, confidence, photo_url, ai_wet_detected, ai_labels, reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        status, 
        latitude, 
        longitude, 
        Date.now(), 
        userId || 'anon', 
        confidence, 
        photoData || null,
        aiWetDetected ? 1 : 0,
        JSON.stringify(aiLabels || []),
        contradictionReason || null
      ]
    );

    return NextResponse.json({ 
      success: true, 
      message: isRemote ? 'Report flagged as remote (low confidence).' : 'Report verified verified within geofence.' 
    });

  } catch (error: any) {
    console.error('Error submitting report:', error);
    return NextResponse.json({ error: `Internal Server Error: ${error.message}` }, { status: 500 });
  }
}
