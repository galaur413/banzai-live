'use client';

import { useState, useRef } from 'react';
import { Loader2, MapPin, AlertTriangle, Droplets, Sun, CloudRain, Camera, Upload } from 'lucide-react';
import dynamic from 'next/dynamic';
import axios from 'axios';
import ExifReader from 'exifreader';

// Dynamically import Map to prevent SSR issues
const Map = dynamic(() => import('./Map'), { ssr: false });

export function ReportModal({ onClose, onReportSuccess }: { onClose: () => void, onReportSuccess: () => void }) {
  const [step, setStep] = useState<'geo' | 'photo' | 'form' | 'confirm-mismatch' | 'submitting' | 'success'>('geo');
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [debugMsg, setDebugMsg] = useState<string | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [contradictionReason, setContradictionReason] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser");
      return;
    }

    setStep('submitting');
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords([position.coords.latitude, position.coords.longitude]);
        setStep('photo');
        setError(null);
      },
      (err) => {
        console.error(err);
        setError("Unable to retrieve your location. Please enable location services.");
        setStep('geo');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const resizeImage = (source: File | Blob | string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (typeof source === 'string') {
        img.src = source;
      } else {
        img.src = URL.createObjectURL(source);
      }
      
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const scaleSize = MAX_WIDTH / img.width;
        
        if (scaleSize < 1) {
             canvas.width = MAX_WIDTH;
             canvas.height = img.height * scaleSize;
        } else {
             canvas.width = img.width;
             canvas.height = img.height;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) { reject("Canvas error"); return; }
        
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = (err) => reject(err);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsProcessing(true);
    setDebugMsg("Reading metadata...");

    try {
      // 1. Verify EXIF Data (Time check)
      console.log("Step 1: Reading EXIF");
      const tags = await ExifReader.load(file);
      const dateTag = tags['DateTimeOriginal'] || tags['DateTimeDigitized'] || tags['DateTime'];
      
      if (dateTag) {
        const dateString = dateTag.description.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
        const photoDate = new Date(dateString);
        const now = new Date();
        const diffMinutes = (now.getTime() - photoDate.getTime()) / (1000 * 60);

        setDebugMsg(`Photo Date: ${dateString} (${Math.round(diffMinutes)} mins ago)`);

        if (diffMinutes > 30) {
          setError(`Photo is ${Math.round(diffMinutes)} mins old! Must be < 30.`);
          e.target.value = ''; 
          setIsProcessing(false);
          return;
        }
      } else {
        // Fallback: Check file.lastModified (common for direct camera captures or fresh downloads)
        const lastMod = file.lastModified;
        if (lastMod) {
           const photoDate = new Date(lastMod);
           const now = new Date();
           const diffMinutes = (now.getTime() - photoDate.getTime()) / (1000 * 60);
           
           setDebugMsg(`No EXIF. Using File Date: ${Math.round(diffMinutes)} mins ago`);
           
           if (diffMinutes > 30) {
             setError(`Photo file is ${Math.round(diffMinutes)} mins old! Must be < 30.`);
             e.target.value = ''; 
             setIsProcessing(false);
             return;
           }
        } else {
          setDebugMsg("No Date Metadata Found in this image.");
          setError("Cannot verify photo age (no metadata). Please take a fresh photo."); 
          e.target.value = ''; 
          setIsProcessing(false);
          return; 
        }
      }

      // 2. Prepare for processing
      let imageBlob: Blob | File = file;

      // 3. Convert HEIC if needed
      if (file.type === "image/heic" || file.name.toLowerCase().endsWith('.heic')) {
        setDebugMsg("Converting HEIC...");
        console.log("Step 2: HEIC detected. Attempting client-side conversion...");
        
        try {
          // Try Client-Side First (Fastest)
          const heicModule = await import('heic2any');
          // @ts-ignore - handling different module export structures
          const heic2any = heicModule.default || heicModule;

          // Ensure clean blob from buffer to avoid browser file handling quirks
          const arrayBuffer = await file.arrayBuffer();
          const cleanBlob = new Blob([arrayBuffer], { type: 'image/heic' });
          
          const convertedBlob = await heic2any({
            blob: cleanBlob,
            toType: "image/jpeg",
            quality: 0.8
          });
          
          imageBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
          setDebugMsg("Client-side HEIC conversion success.");
        } catch (heicErr: any) {
           console.warn("Client-side conversion failed, switching to server-side fallback:", heicErr.message);
           setDebugMsg("Optimizing image on server...");

           // Fallback: Server-Side Conversion
           try {
             const formData = new FormData();
             formData.append('file', file);
             
             const res = await axios.post('/api/convert', formData, {
               headers: { 'Content-Type': 'multipart/form-data' }
             });

             if (res.data.success) {
               setDebugMsg("Server success! Analyzing...");
               
               // Use the server-resized image directly (no need to resize again)
               setPhoto(res.data.image); 
               
               // Check Analysis
               const result = res.data.analysis;
               setAnalysis(result);

               if (result && !result.isValid) {
                 setError(`❌ REJECTED: ${result.reason}`);
                 setIsBlocked(true);
                 setDebugMsg("AI check failed. Submission blocked.");
                 setStep('photo'); // Stay on photo step to retry
                 setIsProcessing(false);
                 return;
               } else {
                 setIsBlocked(false);
                 setError(null);
                 const labels = result?.debug?.labels?.join(', ');
                 setDebugMsg(`Valid Photo. AI saw: ${labels}`);
               }

               setStep('form');
               setIsProcessing(false);
               return; 
             } else {
               throw new Error("Server conversion reported failure");
             }
           } catch (serverErr: any) {
             console.error("Server-side conversion failed:", serverErr);
             setDebugMsg("All conversion methods failed. Trying native...");
             // Last Resort: Pass original file (Safari might handle it)
           }
        }
      } else {
        console.log("Step 2: Standard image format.");
      }

      // 4. Resize/Compress
      setDebugMsg("Compressing image...");
      console.log("Step 3: Resizing image...");
      const resizedBase64 = await resizeImage(imageBlob);
      setPhoto(resizedBase64);

      setStep('form');
      setDebugMsg(null);
      setIsProcessing(false);

    } catch (err: any) {
      console.error("Error processing photo:", err);
      if (typeof err === 'object') {
          console.error("Error details:", JSON.stringify(err, Object.getOwnPropertyNames(err)));
      }
      setDebugMsg(`Error: ${err?.message || 'Unknown error'}`);
      setError(`Failed to verify/process photo. ${err?.message || ''}`);
      e.target.value = '';
      setIsProcessing(false);
    }
  };

  const handleStatusSelect = (status: string) => {
    // Check for contradictions
    // If Status is WET/DAMP/PUDDLES but AI says DRY (isWetDetected = false)
    // OR Status is DRY but AI says WET (isWetDetected = true)
    
    const isWetStatus = ['WET', 'DAMP', 'PUDDLES'].includes(status);
    const aiSaysWet = analysis?.isWetDetected === true;

    // Contradiction detected?
    if (analysis && (isWetStatus !== aiSaysWet)) {
       setPendingStatus(status);
       setStep('confirm-mismatch');
       return;
    }

    submitReport(status);
  };

  const submitReport = async (status: string, force: boolean = false) => {
    if (!coords) return;
    setStep('submitting');
    try {
      await axios.post('/api/report', {
        status,
        latitude: coords[0],
        longitude: coords[1],
        photoData: photo,
        aiWetDetected: analysis?.isWetDetected,
        aiLabels: analysis?.debug?.labels,
        userId: 'anon-web-user',
        forceContradiction: force, // Flag to backend
        contradictionReason: force ? contradictionReason : null
      });
      setStep('success');
      setTimeout(() => {
        onReportSuccess();
        onClose();
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setError(`Failed to submit: ${err.response?.data?.error || err.message}`);
      setStep('form');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-800 w-full max-w-md rounded-2xl p-6 shadow-2xl relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-zinc-500 hover:text-white">✕</button>
        
        <h2 className="text-2xl font-bold text-white mb-2">Report Conditions</h2>
        
        {error && (
          <div className="bg-red-900/30 text-red-400 p-3 rounded-lg mb-4 text-sm flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" /> 
              <span>{error}</span>
            </div>
            {step === 'photo' && (
              <button 
                onClick={() => {
                  setError(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold py-2 px-4 rounded-lg self-end transition-colors"
              >
                Try Again
              </button>
            )}
          </div>
        )}

        {step === 'geo' && (
          <div className="text-center py-8">
            <div className="bg-blue-500/10 text-blue-400 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
              <MapPin size={32} />
            </div>
            <p className="text-zinc-400 mb-6">Step 1: Verify location.</p>
            <button 
              onClick={requestLocation}
              className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-xl w-full transition-all"
            >
              Share Location
            </button>
          </div>
        )}

        {step === 'photo' && (
          <div className="text-center py-8">
            {!isProcessing && (
              <>
                <div className="bg-purple-500/10 text-purple-400 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                  <Camera size={32} />
                </div>
                <p className="text-zinc-400 mb-6 italic">"Show me the concrete"</p>
              </>
            )}
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-4 animate-pulse">
                <Loader2 className="animate-spin text-purple-500 mb-2" size={32} />
                <p className="text-purple-400 font-bold text-sm uppercase tracking-widest">
                  Analyzing Photo...
                </p>
                {debugMsg && (
                   <p className="text-zinc-500 text-xs mt-2 font-mono">{debugMsg}</p>
                )}
              </div>
            ) : (
              <>
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  ref={fileInputRef}
                  onChange={handlePhotoUpload}
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-purple-600 hover:bg-purple-500 text-white font-bold py-3 px-6 rounded-xl w-full transition-all flex items-center justify-center gap-2"
                >
                  <Upload size={20} />
                  Take/Upload Photo
                </button>

                {debugMsg && (
                  <div className="mt-4 p-2 bg-zinc-800 rounded text-xs font-mono text-zinc-400">
                    [DEBUG] {debugMsg}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {step === 'submitting' && (
          <div className="text-center py-12">
            <Loader2 className="animate-spin mx-auto text-blue-500 mb-4" size={48} />
            <p className="text-zinc-400">Processing report...</p>
          </div>
        )}

        {step === 'form' && coords && (
          <div>
            <div className="mb-4">
               {photo ? (
                 <div className="relative w-full rounded-xl overflow-hidden border border-zinc-700 bg-black">
                   <img src={photo} alt="Verification" className="w-full max-h-64 object-contain" />
                   <div className="absolute top-2 right-2 flex gap-2">
                     {analysis?.isWetDetected && (
                        <div className="bg-blue-600 text-[10px] font-bold px-2 py-0.5 rounded text-white uppercase shadow-md animate-pulse">Wetness Detected</div>
                     )}
                   </div>
                 </div>
               ) : (
                 <Map userLocation={coords} />
               )}
            </div>
            
            <p className="text-zinc-400 text-sm mb-4 font-medium text-center italic">What's the status right now?</p>

            <div className="grid grid-cols-2 gap-3">
              <button 
                disabled={isBlocked}
                onClick={() => handleStatusSelect('DRY')} 
                className="flex flex-col items-center p-4 bg-zinc-800 hover:bg-emerald-900/30 border border-zinc-700 hover:border-emerald-500 rounded-xl transition-all group disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Sun className="text-emerald-500 mb-2 group-hover:scale-110 transition-transform" />
                <span className="font-bold text-emerald-400 text-xs">BONE DRY</span>
              </button>
              
              <button 
                disabled={isBlocked}
                onClick={() => handleStatusSelect('DAMP')} 
                className="flex flex-col items-center p-4 bg-zinc-800 hover:bg-yellow-900/30 border border-zinc-700 hover:border-yellow-500 rounded-xl transition-all group disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Droplets className="text-yellow-500 mb-2 group-hover:scale-110 transition-transform" />
                <span className="font-bold text-yellow-400 text-xs">DAMP</span>
              </button>
              
              <button 
                disabled={isBlocked}
                onClick={() => handleStatusSelect('WET')} 
                className="flex flex-col items-center p-4 bg-zinc-800 hover:bg-red-900/30 border border-zinc-700 hover:border-red-500 rounded-xl transition-all group disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <CloudRain className="text-red-500 mb-2 group-hover:scale-110 transition-transform" />
                <span className="font-bold text-red-400 text-xs">SOAKED</span>
              </button>

              <button 
                disabled={isBlocked}
                onClick={() => handleStatusSelect('PUDDLES')} 
                className="flex flex-col items-center p-4 bg-zinc-800 hover:bg-blue-900/30 border border-zinc-700 hover:border-blue-500 rounded-xl transition-all group disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <AlertTriangle className="text-blue-500 mb-2 group-hover:scale-110 transition-transform" />
                <span className="font-bold text-blue-400 text-xs">PUDDLES</span>
              </button>
            </div>
          </div>
        )}

        {step === 'confirm-mismatch' && (
           <div className="text-center py-6">
              <div className="bg-orange-500/10 text-orange-400 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                 <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Wait a second...</h3>
              <p className="text-zinc-400 mb-6 text-sm px-4">
                 Our AI analyzed your photo and detected <strong>{analysis?.isWetDetected ? "WETNESS" : "DRY CONCRETE"}</strong>, 
                 but you are reporting <strong>{pendingStatus}</strong>.
              </p>

              <div className="mb-4 px-4">
                <textarea
                  placeholder="Tell us why (e.g., 'It's raining right now', 'Puddle out of frame')..."
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl p-3 text-white text-sm focus:ring-2 focus:ring-orange-500 outline-none resize-none"
                  rows={3}
                  value={contradictionReason}
                  onChange={(e) => setContradictionReason(e.target.value)}
                />
              </div>
              
              <div className="flex flex-col gap-3">
                 <button 
                   onClick={() => setStep('form')}
                   className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold py-3 px-6 rounded-xl w-full transition-all"
                 >
                   Let me double check
                 </button>
                 <button 
                   disabled={!contradictionReason.trim()}
                   onClick={() => pendingStatus && submitReport(pendingStatus, true)}
                   className="bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 border border-orange-600/50 font-bold py-3 px-6 rounded-xl w-full transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                 >
                   I am sure (Submit with Low Confidence)
                 </button>
              </div>
           </div>
        )}

        {step === 'success' && (
          <div className="text-center py-12">
            <div className="text-5xl mb-4">🤙</div>
            <h3 className="text-xl font-bold text-white">Report Received!</h3>
            <p className="text-zinc-400">Thanks for helping the community.</p>
          </div>
        )}

      </div>
    </div>
  );
}