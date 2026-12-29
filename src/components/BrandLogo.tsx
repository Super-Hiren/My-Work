import React, { useId } from 'react';

interface BrandLogoProps {
  className?: string;
  size?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '', size = 32 }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `ms-bg-${uid}`;
  const glowId = `ms-glow-${uid}`;
  const markId = `ms-mark-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-label="MySpace OS logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312e81" />
          <stop offset="52%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.82" cy="0.18" r="0.62">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={markId} x1="16" y1="18" x2="48" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e0e7ff" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect width="64" height="64" rx="16" fill={`url(#${glowId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="15.25"
        stroke="#ffffff"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <path
        d="M17.5 44V22.5c0-1.66 2.02-2.48 3.18-1.29L32 32.85l11.32-11.64c1.16-1.19 3.18-.37 3.18 1.29V44"
        stroke={`url(#${markId})`}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="47.5" cy="16.5" r="2.6" fill="#7dd3fc" />
      <path
        d="M15 47.5c8.5 3.6 25.5 3.6 34 0"
        stroke="#7dd3fc"
        strokeOpacity="0.75"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
};
