import React, { useEffect, useRef, useState } from 'react';
// Fix: Import as wildcard to handle potential CDN export mismatches
// @ts-ignore
import * as cameraUtils from '@mediapipe/camera_utils';
// @ts-ignore
import * as faceMeshModule from '@mediapipe/face_mesh';
// @ts-ignore
import * as handsModule from '@mediapipe/hands';

import { createSnowflake, updateSnowflakes, drawSnow } from '../utils/snow';
import { SnowParticle, DetectionStatus } from '../types';

export const WinterWindow: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement>(null);
  const snowCanvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<DetectionStatus>(DetectionStatus.LOADING);
  const [fogIntensity, setFogIntensity] = useState<number>(0.5); // 0.0 to 1.0

  // State refs for animation loop
  const isMouthOpenRef = useRef<boolean>(false);
  const handPositionRef = useRef<{ x: number; y: number } | null>(null);
  const prevHandPositionRef = useRef<{ x: number; y: number } | null>(null); // To smooth lines
  const snowParticlesRef = useRef<SnowParticle[]>([]);
  const isHandPresentRef = useRef<boolean>(false);

  // Constants
  const FOG_DECAY_RATE = 0.002; // Slightly faster decay for dynamic feel
  const ERASER_RADIUS = 30; // Reduced from 60 for finer control

  // Initialize MediaPipe
  useEffect(() => {
    if (!videoRef.current || !fogCanvasRef.current || !snowCanvasRef.current) return;

    let active = true;

    const init = async () => {
      try {
        // Resolve Classes safely handling different ESM bundle structures (default vs named)
        // @ts-ignore
        const Camera = cameraUtils.Camera || cameraUtils.default?.Camera;
        // @ts-ignore
        const FaceMesh = faceMeshModule.FaceMesh || faceMeshModule.default?.FaceMesh || faceMeshModule.default;
        // @ts-ignore
        const Hands = handsModule.Hands || handsModule.default?.Hands || handsModule.default;

        if (!Camera || !FaceMesh || !Hands) {
            throw new Error("Vision modules (MediaPipe) failed to load correctly from bundle.");
        }

        const faceMesh = new FaceMesh({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
        });

        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        faceMesh.onResults((results: any) => {
          if (!active) return;
          if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];
            const upperLip = landmarks[13];
            const lowerLip = landmarks[14];
            
            const topHead = landmarks[10];
            const bottomHead = landmarks[152];
            const faceHeight = Math.sqrt(
                Math.pow(topHead.x - bottomHead.x, 2) + Math.pow(topHead.y - bottomHead.y, 2)
            );

            const lipDistance = Math.sqrt(
              Math.pow(upperLip.x - lowerLip.x, 2) + Math.pow(upperLip.y - lowerLip.y, 2)
            );

            if (faceHeight > 0 && (lipDistance / faceHeight) > 0.03) {
                isMouthOpenRef.current = true;
            } else {
                isMouthOpenRef.current = false;
            }
          } else {
            isMouthOpenRef.current = false;
          }
        });

        const hands = new Hands({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
        });

        hands.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

        hands.onResults((results: any) => {
          if (!active) return;
          if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            isHandPresentRef.current = true;
            const landmarks = results.multiHandLandmarks[0];
            const indexTip = landmarks[8];
            handPositionRef.current = { x: indexTip.x, y: indexTip.y };
          } else {
            isHandPresentRef.current = false;
            handPositionRef.current = null;
            prevHandPositionRef.current = null;
          }
        });

        // Camera setup
        const camera = new Camera(videoRef.current, {
          onFrame: async () => {
            if (active && videoRef.current) {
              try {
                await faceMesh.send({ image: videoRef.current });
                await hands.send({ image: videoRef.current });
              } catch (e) {
                console.error("Frame processing error:", e);
              }
            }
          },
          width: 1280,
          height: 720,
        });

        await camera.start();
        if (active) setStatus(DetectionStatus.active);
      } catch (err: any) {
        console.error("Initialization error:", err);
        if (active) setStatus(DetectionStatus.ERROR);
      }
    };

    init();

    return () => {
      active = false;
    };
  }, []);

  // Update a ref for fog intensity so the animation loop can read the latest state
  const fogIntensityRef = useRef(fogIntensity);
  useEffect(() => {
    fogIntensityRef.current = fogIntensity;
  }, [fogIntensity]);

  // Animation Loop (Canvas Rendering)
  useEffect(() => {
    let animationFrameId: number;
    
    const renderLoop = () => {
      const fogCanvas = fogCanvasRef.current;
      const snowCanvas = snowCanvasRef.current;
      
      if (fogCanvas && snowCanvas) {
        const fogCtx = fogCanvas.getContext('2d');
        const snowCtx = snowCanvas.getContext('2d');
        
        // Ensure canvas matches window size
        if (fogCanvas.width !== window.innerWidth || fogCanvas.height !== window.innerHeight) {
            fogCanvas.width = window.innerWidth;
            fogCanvas.height = window.innerHeight;
            snowCanvas.width = window.innerWidth;
            snowCanvas.height = window.innerHeight;
            // Initialize with some initial particles
            if (snowParticlesRef.current.length === 0) {
                for(let i=0; i<50; i++) snowParticlesRef.current.push(createSnowflake(window.innerWidth, window.innerHeight));
            }
        }

        const width = fogCanvas.width;
        const height = fogCanvas.height;

        // --- FOG LOGIC ---
        if (fogCtx) {
            // 1. Fog Behavior
            if (isMouthOpenRef.current) {
                // If mouth is open: Buildup Fog (and PAUSE decay for stronger effect)
                fogCtx.globalCompositeOperation = 'source-over';
                // Add white haze, intensity controlled by slider (base 0.008 + slider)
                const buildUpRate = 0.008 + (fogIntensityRef.current * 0.03);
                fogCtx.fillStyle = `rgba(255, 255, 255, ${buildUpRate})`; 
                fogCtx.fillRect(0, 0, width, height);
            } else {
                // If mouth is closed: Natural Decay (evaporation)
                fogCtx.globalCompositeOperation = 'destination-out';
                fogCtx.fillStyle = `rgba(0, 0, 0, ${FOG_DECAY_RATE})`;
                fogCtx.fillRect(0, 0, width, height);
            }

            // 2. Fog Eraser (Finger) - Always active if hand is detected
            if (handPositionRef.current) {
                const { x, y } = handPositionRef.current;
                
                // Helper to draw a single eraser stamp
                const drawEraser = (normX: number, normY: number) => {
                   // Map normalized coordinates to canvas (Mirroring X)
                   const cx = (1 - normX) * width;
                   const cy = normY * height;

                   fogCtx.globalCompositeOperation = 'destination-out';
                   const gradient = fogCtx.createRadialGradient(cx, cy, ERASER_RADIUS * 0.2, cx, cy, ERASER_RADIUS);
                   gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
                   gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
                   
                   fogCtx.fillStyle = gradient;
                   fogCtx.beginPath();
                   fogCtx.arc(cx, cy, ERASER_RADIUS, 0, Math.PI * 2);
                   fogCtx.fill();
                };

                // Interpolation: Fill gaps between previous frame and current frame
                if (prevHandPositionRef.current) {
                    const prevX = prevHandPositionRef.current.x;
                    const prevY = prevHandPositionRef.current.y;
                    
                    // Calculate distance in normalized coords
                    const dist = Math.sqrt(Math.pow(x - prevX, 2) + Math.pow(y - prevY, 2));
                    
                    // Calculate steps based on distance (approximate screen pixels)
                    const pixelDist = dist * Math.max(width, height);
                    const steps = Math.ceil(pixelDist / (ERASER_RADIUS / 4)); 

                    for (let i = 0; i < steps; i++) {
                        const t = i / steps;
                        const interpX = prevX + (x - prevX) * t;
                        const interpY = prevY + (y - prevY) * t;
                        drawEraser(interpX, interpY);
                    }
                }

                // Draw at current position
                drawEraser(x, y);

                // Update history
                prevHandPositionRef.current = { x, y };
            } else {
                prevHandPositionRef.current = null;
            }
        }

        // --- SNOW LOGIC ---
        if (snowCtx) {
             const isSnowActive = !isHandPresentRef.current;
             
             snowParticlesRef.current = updateSnowflakes(
                 snowParticlesRef.current, 
                 width, 
                 height, 
                 isSnowActive
             );
             
             drawSnow(snowCtx, snowParticlesRef.current, width, height);
        }
      }
      
      animationFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return (
    <div className="relative w-full h-full bg-black">
      {/* 
        Video Feed
        We use a single video element that serves as both the MP input source and the background display.
        CSS transform mirrors it for a natural "mirror" feel.
      */}
      <video
        ref={videoRef}
        className="absolute top-0 left-0 w-full h-full object-cover transform -scale-x-100"
        playsInline
        muted
      />

      {/* Fog Layer */}
      <canvas
        ref={fogCanvasRef}
        className="absolute top-0 left-0 w-full h-full pointer-events-none z-10"
      />

      {/* Snow Layer */}
      <canvas
        ref={snowCanvasRef}
        className="absolute top-0 left-0 w-full h-full pointer-events-none z-20"
      />

      {/* UI Overlay */}
      <div className="absolute top-4 left-4 z-30 flex flex-col gap-2 pointer-events-auto">
        <h1 className="text-white text-2xl font-light tracking-widest opacity-80 uppercase">Winter Window</h1>
        <div className="flex items-center gap-2">
           <div className={`w-3 h-3 rounded-full ${status === DetectionStatus.active ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`}></div>
           <span className="text-white/60 text-xs font-mono">{status === DetectionStatus.LOADING ? 'Initializing Vision Models...' : 'Systems Active'}</span>
        </div>
        
        <div className="bg-black/40 backdrop-blur-md p-4 rounded-lg border border-white/10 max-w-xs transition-all hover:bg-black/60">
            <p className="text-white/80 text-sm mb-2">Instructions:</p>
            <ul className="text-white/60 text-xs space-y-1 list-disc pl-4 mb-4">
                <li>Open mouth to <span className="text-blue-200">fog glass</span>.</li>
                <li>Index finger to <span className="text-blue-200">wipe clean</span>.</li>
                <li>No hands = <span className="text-blue-200">Snow</span>.</li>
            </ul>

            <div className="border-t border-white/10 pt-3">
                <label className="text-white/80 text-xs flex justify-between mb-2">
                    <span>Fog Intensity</span>
                    <span>{Math.round(fogIntensity * 100)}%</span>
                </label>
                <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.1"
                    value={fogIntensity}
                    onChange={(e) => setFogIntensity(parseFloat(e.target.value))}
                    className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer hover:bg-white/30 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-blue-300 [&::-webkit-slider-thumb]:rounded-full"
                />
            </div>
        </div>
      </div>
      
      {/* Error Overlay */}
      {status === DetectionStatus.ERROR && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md">
              <div className="text-center p-8 max-w-md bg-red-900/20 rounded-2xl border border-red-500/30">
                  <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <span className="text-red-500 text-3xl">!</span>
                  </div>
                  <h2 className="text-red-200 text-xl font-light mb-4">Failed to initialize</h2>
                  <p className="text-red-100/60 text-sm mb-6">
                      There was an error loading the vision models or accessing your camera. 
                      Please ensure you have granted camera permissions and are using a modern browser.
                  </p>
                  <button 
                    onClick={() => window.location.reload()}
                    className="px-6 py-2 bg-red-500 hover:bg-red-600 text-white rounded-full transition-colors font-medium"
                  >
                    Try Again
                  </button>
              </div>
          </div>
      )}

      {/* Loading Overlay */}
      {status === DetectionStatus.LOADING && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
              <div className="text-center">
                  <div className="w-16 h-16 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mx-auto mb-4"></div>
                  <p className="text-blue-200 font-light tracking-wider animate-pulse">Loading Experience...</p>
              </div>
          </div>
      )}
    </div>
  );
};