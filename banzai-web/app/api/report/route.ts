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
    
    // HARD BLOCK: If > 1 mile, reject immediately
    if (distance > 1.0) {
      return NextResponse.json({ 
        error: `You are too far away (${distance.toFixed(2)} miles). You must be within 1 mile of Banzai Pipeline to submit.` 
      }, { status: 400 });
    }

    let confidence = 0.0; // Start at 0
    let isRemote = false;

    if (distance <= GEOFENCE_RADIUS_MILES) {
      confidence += 0.7; // Major boost for being on-site
    } else {
      isRemote = true;
      confidence += 0.1; // Low base for remote reports
    }

    // Photo Boost (Required, so this is essentially a constant +0.3)
    if (photoData) {
      confidence += 0.3;
    }
    
    // Penalize for contradiction
    if (forceContradiction) {
       confidence -= 0.4; // Deduct for mismatch instead of forcing fixed value
    }
    
    // Clamp confidence between 0.1 and 1.0
    confidence = Math.max(0.1, Math.min(1.0, confidence));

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

  } catch (error: unknown) {
    console.error('Error submitting report:', error);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const err = error as any;
    return NextResponse.json({ error: `Internal Server Error: ${err.message}` }, { status: 500 });
  }
}
