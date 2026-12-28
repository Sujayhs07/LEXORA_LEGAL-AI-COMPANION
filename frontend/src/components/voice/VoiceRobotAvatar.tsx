'use client';

/**
 * Interactive LEXORA Legal Robot Avatar (`VoiceRobotAvatar`).
 *
 * What: Custom animated SVG robot icon tailored to LEXORA's Forest Green (#173D32),
 *       Antique Brass (#B77B50), and Warm Parchment (#F3EBDD) palette with real-time
 *       visual states (`idle`, `listening`, `thinking`, `speaking`).
 * Why: Gives the Voice Legal Companion an approachable, living robot presence on
 *      the floating launcher dock, drawer header, and interactive voice orb.
 * Used by: `VoiceAgentWidget.tsx`.
 */

import React, { useState } from 'react';

interface VoiceRobotAvatarProps {
  state: 'idle' | 'listening' | 'thinking' | 'speaking';
  size?: 'sm' | 'md' | 'lg';
}

export default function VoiceRobotAvatar({ state, size = 'md' }: VoiceRobotAvatarProps) {
  const [hovered, setHovered] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
      ? 'w-14 h-14'
      : 'w-10 h-10';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative inline-flex items-center justify-center select-none transition-transform duration-300 ${dims} ${
        hovered ? '-translate-y-0.5 scale-105' : ''
      }`}
    >
      {/* Dynamic Outer Halo Ring */}
      {state === 'listening' && (
        <span className="absolute inset-0 rounded-full border-2 border-[#992E2E]/70 animate-ping" />
      )}
      {state === 'speaking' && (
        <span className="absolute -inset-1 rounded-full border-2 border-[#B77B50]/80 animate-pulse" />
      )}
      {state === 'thinking' && (
        <span className="absolute -inset-1 rounded-full border-2 border-dashed border-[#B77B50] animate-spin" />
      )}

      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-sm"
        aria-hidden="true"
      >
        {/* Floating Thinking Sparks when thinking */}
        {state === 'thinking' && (
          <g>
            <circle cx="46" cy="11" r="1.8" fill="#B77B50">
              <animate attributeName="opacity" values="0.2;1;0.2" dur="1.1s" begin="0s" repeatCount="indefinite" />
              <animate attributeName="cy" values="12;9;12" dur="1.1s" begin="0s" repeatCount="indefinite" />
            </circle>
            <circle cx="52" cy="7.5" r="2.4" fill="#B77B50">
              <animate attributeName="opacity" values="0.2;1;0.2" dur="1.1s" begin="0.25s" repeatCount="indefinite" />
              <animate attributeName="cy" values="8.5;5.5;8.5" dur="1.1s" begin="0.25s" repeatCount="indefinite" />
            </circle>
            <circle cx="57" cy="4" r="1.6" fill="#173D32">
              <animate attributeName="opacity" values="0.2;1;0.2" dur="1.1s" begin="0.5s" repeatCount="indefinite" />
            </circle>
          </g>
        )}

        {/* Top Antenna Mast & Brass Beacon */}
        <line x1="32" y1="6" x2="32" y2="15" stroke="#B77B50" strokeWidth="2.8" strokeLinecap="round" />
        <circle
          cx="32"
          cy="6.5"
          r="3.8"
          fill={state === 'listening' ? '#EF4444' : state === 'speaking' ? '#FBBF24' : '#B77B50'}
        >
          {(state === 'listening' || state === 'speaking' || state === 'thinking') && (
            <animate attributeName="r" values="3.2;4.6;3.2" dur="0.9s" repeatCount="indefinite" />
          )}
        </circle>

        {/* Left & Right Ear Receivers */}
        <rect x="6" y="26" width="6" height="16" rx="3" fill="#B77B50" />
        <rect x="52" y="26" width="6" height="16" rx="3" fill="#B77B50" />
        <circle cx="9" cy="34" r="1.6" fill="#F3EBDD">
          {state === 'listening' && (
            <animate attributeName="opacity" values="1;0.2;1" dur="0.6s" repeatCount="indefinite" />
          )}
        </circle>
        <circle cx="55" cy="34" r="1.6" fill="#F3EBDD">
          {state === 'listening' && (
            <animate attributeName="opacity" values="0.2;1;0.2" dur="0.6s" repeatCount="indefinite" />
          )}
        </circle>

        {/* Robot Head Chassis */}
        <rect
          x="11"
          y="15"
          width="42"
          height="38"
          rx="12"
          fill="#173D32"
          stroke="#B77B50"
          strokeWidth="2.4"
        />

        {/* Subtle Inner Crown Accent */}
        <path d="M22 19.5H42" stroke="#315D49" strokeWidth="2" strokeLinecap="round" />

        {/* Visor Faceplate */}
        <rect x="16" y="22" width="32" height="24" rx="7" fill="#0F2921" stroke="#315D49" strokeWidth="1.5" />

        {/* Expressive Interactive Eyes */}
        {state === 'thinking' ? (
          <>
            <circle cx="24" cy="31" r="2.8" fill="#F3EBDD">
              <animate attributeName="cx" values="22;27;22" dur="1s" repeatCount="indefinite" />
            </circle>
            <circle cx="40" cy="31" r="2.8" fill="#F3EBDD">
              <animate attributeName="cx" values="37;42;37" dur="1s" repeatCount="indefinite" />
            </circle>
          </>
        ) : state === 'speaking' ? (
          <>
            {/* Happy curved speaking eyes */}
            <path d="M21 31.5 Q24.5 27.5 28 31.5" stroke="#F3EBDD" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <path d="M36 31.5 Q39.5 27.5 43 31.5" stroke="#F3EBDD" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            {/* Idle / Listening blinking eyes */}
            <rect
              x="21.5"
              y={state === 'listening' ? '27.5' : '28.5'}
              width="5.5"
              height={state === 'listening' ? '6.5' : hovered ? '6' : '5'}
              rx="2.6"
              fill={state === 'listening' ? '#FCA5A5' : '#F3EBDD'}
            >
              {state === 'idle' && (
                <animate
                  attributeName="height"
                  values="5;5;1;5;5"
                  keyTimes="0;0.9;0.94;0.98;1"
                  dur="4s"
                  repeatCount="indefinite"
                />
              )}
            </rect>
            <rect
              x="37"
              y={state === 'listening' ? '27.5' : '28.5'}
              width="5.5"
              height={state === 'listening' ? '6.5' : hovered ? '6' : '5'}
              rx="2.6"
              fill={state === 'listening' ? '#FCA5A5' : '#F3EBDD'}
            >
              {state === 'idle' && (
                <animate
                  attributeName="height"
                  values="5;5;1;5;5"
                  keyTimes="0;0.9;0.94;0.98;1"
                  dur="4s"
                  repeatCount="indefinite"
                />
              )}
            </rect>
          </>
        )}

        {/* Animated Equalizer / Smile Mouth */}
        {state === 'speaking' || state === 'listening' ? (
          <g>
            {[24, 28, 32, 36, 40].map((bx, i) => (
              <rect
                key={bx}
                x={bx - 1}
                y="37.5"
                width="2.2"
                height="4.5"
                rx="1.1"
                fill={state === 'listening' ? '#FCA5A5' : '#B77B50'}
              >
                <animate
                  attributeName="height"
                  values={i % 2 === 0 ? '2.5;6.5;2.5' : '5.5;2;5.5'}
                  dur={state === 'speaking' ? '0.45s' : '0.7s'}
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="y"
                  values={i % 2 === 0 ? '39.5;37.5;39.5' : '38;40;38'}
                  dur={state === 'speaking' ? '0.45s' : '0.7s'}
                  repeatCount="indefinite"
                />
              </rect>
            ))}
          </g>
        ) : state === 'thinking' ? (
          <line x1="25" y1="40" x2="39" y2="40" stroke="#B77B50" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
        ) : (
          <path
            d={hovered ? 'M25 38.5 Q32 43.5 39 38.5' : 'M26 39 Q32 42.5 38 39'}
            stroke="#B77B50"
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* Neck Collar Base */}
        <rect x="24" y="53" width="16" height="4.5" rx="2.2" fill="#B77B50" />
      </svg>
    </div>
  );
}
