import React, { useEffect, useRef, useState } from 'react';

interface WheelProps {
  isSpinning: boolean;
  targetNumber: number | null; // 0-7
  onStop: () => void;
}

const SEGMENTS = 8;
const SEGMENT_ANGLE = 360 / SEGMENTS;
const WHEEL_SIZE = 320;
const CENTER = WHEEL_SIZE / 2;
const RADIUS = WHEEL_SIZE / 2 - 10;

// Number mapping: 0-7. 
// Standard layouts often randomize, but for simplicity:
// 0, 1, 2, 3, 4, 5, 6, 7 (Clockwise)
// To stop at X, we need to rotate so X is at the TOP (270 degrees or -90 degrees in CSS land).
// If 0 is at 0 degrees (Right), to get 0 to Top (-90), we rotate -90.
// Let's define 0 at the top for simplicity in drawing, then rotate.

export const Wheel: React.FC<WheelProps> = ({ isSpinning, targetNumber, onStop }) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [rotation, setRotation] = useState(0);
  const [isDecelerating, setIsDecelerating] = useState(false);

  // Animation frame ID for the idle spin
  const spinFrame = useRef<number>();
  const currentRotationRef = useRef(0);
  const speedRef = useRef(0);

  useEffect(() => {
    if (isSpinning && targetNumber === null) {
      // START SPINNING (Idle infinite spin)
      setIsDecelerating(false);
      speedRef.current = 15; // degrees per frame (approx 900 deg/sec)
      
      const animate = () => {
        currentRotationRef.current = (currentRotationRef.current + speedRef.current) % 360;
        setRotation(currentRotationRef.current);
        spinFrame.current = requestAnimationFrame(animate);
      };
      spinFrame.current = requestAnimationFrame(animate);

    } else if (isSpinning && targetNumber !== null && !isDecelerating) {
      // TARGET RECEIVED - START DECELERATION
      setIsDecelerating(true);
      if (spinFrame.current) cancelAnimationFrame(spinFrame.current);

      // Calculate target angle
      // We want the target number to be at the TOP.
      // The wheel has 8 segments. 
      // Let's say Segment 0 is at [0, 45deg]. To center it at top (270deg/ -90deg), we need specific rotation.
      // Actually, let's render Segment 0 centered at 0 deg (Top) in the SVG to make math easy.
      // If Segment i is at (i * 45) degrees.
      // To get Segment i to the top (0 deg relative to pointer), we need to rotate the container by -(i * 45).
      // Plus some extra spins for effect.
      
      const singleSegmentWedge = 360 / SEGMENTS;
      // Target angle to align the specific number under the needle
      const targetWedgeAngle = targetNumber * singleSegmentWedge;
      
      // Current rotation might be anything (0-360).
      // We want to land on a value where: (FinalRotation % 360) == -targetWedgeAngle (normalized)
      // But since we rotate clockwise, we effectively want (360 - targetWedgeAngle).
      
      const currentMod = currentRotationRef.current % 360;
      const desiredEndRotationInOneTurn = (360 - targetWedgeAngle) % 360;
      
      // Ensure we do at least 3 more full spins + the difference
      let delta = desiredEndRotationInOneTurn - currentMod;
      if (delta < 0) delta += 360;
      delta += 360 * 4; // Add 4 full spins

      const finalRotation = currentRotationRef.current + delta;

      // Apply CSS transition
      setRotation(finalRotation);
      
      // Wait for transition to end to call onStop
      // CSS transition duration matches the timeout
      setTimeout(() => {
        onStop();
      }, 5000); // 5 seconds deceleration
    }

    return () => {
      if (spinFrame.current) cancelAnimationFrame(spinFrame.current);
    };
  }, [isSpinning, targetNumber, isDecelerating, onStop]);

  // Helper to generate SVG path for a segment
  const getSectorPath = (x: number, y: number, outerRadius: number, a1: number, a2: number) => {
    const degToRad = (d: number) => (d - 90) * Math.PI / 180.0; // -90 to start from top
    const x1 = x + outerRadius * Math.cos(degToRad(a1));
    const y1 = y + outerRadius * Math.sin(degToRad(a1));
    const x2 = x + outerRadius * Math.cos(degToRad(a2));
    const y2 = y + outerRadius * Math.sin(degToRad(a2));

    return `M${x},${y} L${x1},${y1} A${outerRadius},${outerRadius} 0 0,1 ${x2},${y2} Z`;
  };

  return (
    <div className="relative w-[320px] h-[320px] mx-auto my-8">
      {/* Pointer / Indicator */}
      <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 w-0 h-0 
        border-l-[15px] border-l-transparent
        border-r-[15px] border-r-transparent
        border-t-[30px] border-t-cyber-neon
        filter drop-shadow-[0_0_5px_rgba(34,211,238,0.8)]">
      </div>

      {/* The Wheel */}
      <div 
        ref={wheelRef}
        className="w-full h-full rounded-full overflow-hidden relative border-4 border-cyber-700 shadow-2xl shadow-black wheel-shadow"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: isDecelerating ? 'transform 5s cubic-bezier(0.1, 0, 0.1, 1)' : 'none'
        }}
      >
        <svg width={WHEEL_SIZE} height={WHEEL_SIZE} viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}>
          {Array.from({ length: SEGMENTS }).map((_, i) => {
            const startAngle = i * SEGMENT_ANGLE - (SEGMENT_ANGLE / 2);
            const endAngle = startAngle + SEGMENT_ANGLE;
            // Alternating colors
            const isEven = i % 2 === 0;
            const color = isEven ? '#0f172a' : '#dc2626'; // Dark Slate vs Red
            
            // Highlight 0 slightly differently or just standard roulette style
            const fillColor = i === 0 ? '#16a34a' : (i % 2 === 0 ? '#1e293b' : '#b91c1c'); // 0 is Green, others Black/Red

            return (
              <g key={i}>
                <path
                  d={getSectorPath(CENTER, CENTER, RADIUS, startAngle, endAngle)}
                  fill={fillColor}
                  stroke="#334155"
                  strokeWidth="2"
                />
                {/* Text Number */}
                <text
                  x={CENTER + (RADIUS * 0.75) * Math.cos(((i * SEGMENT_ANGLE) - 90) * Math.PI / 180)}
                  y={CENTER + (RADIUS * 0.75) * Math.sin(((i * SEGMENT_ANGLE) - 90) * Math.PI / 180)}
                  fill="white"
                  fontSize="24"
                  fontWeight="bold"
                  fontFamily="Orbitron"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${i * SEGMENT_ANGLE}, ${CENTER + (RADIUS * 0.75) * Math.cos(((i * SEGMENT_ANGLE) - 90) * Math.PI / 180)}, ${CENTER + (RADIUS * 0.75) * Math.sin(((i * SEGMENT_ANGLE) - 90) * Math.PI / 180)})`}
                >
                  {i}
                </text>
              </g>
            );
          })}
        </svg>
        
        {/* Center Hub */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-cyber-900 rounded-full border-2 border-cyber-neon flex items-center justify-center z-10 shadow-neon">
           <div className="w-3 h-3 bg-cyber-neon rounded-full animate-pulse"></div>
        </div>
      </div>
      
      {/* Decorative Ring */}
      <div className="absolute inset-0 rounded-full border-[8px] border-cyber-800 pointer-events-none opacity-50"></div>
    </div>
  );
};
