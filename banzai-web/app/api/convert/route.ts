import { NextResponse } from 'next/server';
import heicConvert from 'heic-convert';
import sharp from 'sharp';
import { GoogleGenerativeAI } from '@google/generative-ai';

async function analyzeWithGemini(buffer: Buffer) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_key_here') return null;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

    const prompt = `
      You are a strict automated content moderator for a skatepark condition app.
      
      Your SOLE job is to determine if this image is of an OUTDOOR CONCRETE SKATEPARK surface.
      
      AUTOMATIC REJECTION CRITERIA (Set isSkateparkOrConcrete = FALSE):
      - Animals (Cats, Dogs, etc.)
      - Indoor Flooring (Wood, Carpet, Tile, Rugs)
      - Furniture (Beds, Sofas, Desks)
      - People/Selfies (unless they are clearly skating on concrete)
      - Electronics / Screens
      - Food / Drink
      
      ACCEPTANCE CRITERIA (Set isSkateparkOrConcrete = TRUE):
      - Outdoor Grey Concrete surfaces.
      - Asphalt with painted lines.
      - Ramps, Bowls, Coping, Rails.
      
      WETNESS:
      - Is it WET? (Puddles, dark patches, rain).
      
      Return valid JSON only:
      {
        "isSkateparkOrConcrete": boolean,
        "isWet": boolean,
        "reason": "Very short reason (e.g., 'Rejected: Detected a Cat', 'Accepted: Concrete Bowl')"
      }
    `;

    const imagePart = {
      inlineData: {
        data: buffer.toString('base64'),
        mimeType: "image/jpeg",
      },
    };

    const result = await model.generateContent([prompt, imagePart]);
    const response = await result.response;
    const text = response.text();
    
    // Clean code blocks if present
    const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleanText);

  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    let buffer = Buffer.from(await file.arrayBuffer());
    const isHeic = file.name.toLowerCase().endsWith('.heic') || file.type === 'image/heic';

    if (isHeic) {
      try {
        buffer = await heicConvert({
          buffer: buffer,
          format: 'JPEG',
          quality: 0.8
        });
      } catch (e) {
        console.warn("Server HEIC conversion failed:", e);
      }
    }

    const image = sharp(buffer);
    const stats = await image.stats();
    const { channels } = stats;
    const brightness = (channels[0].mean * 0.299 + channels[1].mean * 0.587 + channels[2].mean * 0.114);
    const maxCh = Math.max(channels[0].mean, channels[1].mean, channels[2].mean);
    const minCh = Math.min(channels[0].mean, channels[1].mean, channels[2].mean);
    const saturation = maxCh === 0 ? 0 : (maxCh - minCh) / maxCh;

    // Call Tier 2: Gemini Vision
    const aiResult = await analyzeWithGemini(buffer);

    const analysis = {
      isValid: true,
      isWetDetected: false,
      reason: null as string | null,
      debug: { brightness: Math.round(brightness), saturation: saturation.toFixed(2), labels: [aiResult?.reason || "No AI response"] }
    };

    // Rule 1: Too Dark
    if (brightness < 40) {
      analysis.isValid = false;
      analysis.reason = "Image is too dark.";
    }

    // Rule 2: Gemini Analysis
    if (aiResult) {
       if (!aiResult.isSkateparkOrConcrete) {
         analysis.isValid = false;
         analysis.reason = `REJECTED BY AI: ${aiResult.reason}`;
       }
       
       if (aiResult.isWet) {
         analysis.isWetDetected = true;
       }
    } else {
       // FAIL SECURE: If AI failed to run, do not trust the image.
       console.warn("AI Analysis failed to return result. Defaulting to INVALID.");
       analysis.isValid = false;
       analysis.reason = "AI Verification Service Unavailable. Cannot verify photo.";
    }

    const resizedBuffer = await image
      .rotate() // Auto-rotate based on EXIF
      .resize(800, 600, { fit: 'inside' })
      .toFormat('jpeg', { quality: 80 })
      .toBuffer();

    const dataUrl = `data:image/jpeg;base64,${resizedBuffer.toString('base64')}`;

    return NextResponse.json({ success: true, image: dataUrl, analysis });

  } catch (error: unknown) {
    console.error('Processing failed:', error);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const err = error as any;
    return NextResponse.json({ error: 'Processing failed', details: err.message }, { status: 500 });
  }
}