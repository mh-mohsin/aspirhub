import React, { useId } from 'react';

export interface LogoProps {
  showTagline?: boolean;
  iconOnly?: boolean;
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const AspirHubIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 40,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const aGradId = `ah-a-${uid}`;
  const swooshGradId = `ah-sw-${uid}`;
  const pageLeftId = `ah-pl-${uid}`;
  const pageRightId = `ah-pr-${uid}`;
  const starGradId = `ah-st-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="8 5 86 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ flexShrink: 0, display: 'block' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={aGradId} x1="18" y1="84" x2="78" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0A2558" />
          <stop offset="55%" stopColor="#0F46B5" />
          <stop offset="100%" stopColor="#0066FF" />
        </linearGradient>
        <linearGradient id={swooshGradId} x1="10" y1="66" x2="84" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id={pageLeftId} x1="24" y1="74" x2="50" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id={pageRightId} x1="50" y1="74" x2="76" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={starGradId} x1="74" y1="5" x2="94" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Stylized bold "A" with hollow inner counter */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M44.2 14.5C45.3 11.7 47.4 10 50 10C52.6 10 54.7 11.7 55.8 14.5L83 80.5C83.7 82.2 82.4 84 80.6 84H67.4C65.6 84 64 82.9 63.3 81.2L58.8 69.8C55.9 67.8 53 66.8 50 66.8C47 66.8 44.1 67.8 41.2 69.8L36.7 81.2C36 82.9 34.4 84 32.6 84H19.4C17.6 84 16.3 82.2 17 80.5L44.2 14.5ZM50 28.5L41.8 50.8H58.2L50 28.5Z"
        fill={`url(#${aGradId})`}
      />

      {/* Open book cover base integrated into lower base of "A" */}
      <path
        d="M50 89.2C40.5 82.5 30.2 81.2 19.6 83.2C18.5 83.4 17.6 82.6 17.6 81.5V79.8C17.6 78.9 18.2 78.1 19.1 78C30.4 76 41 77.6 50 84.4C59 77.6 69.6 76 80.9 78C81.8 78.1 82.4 78.9 82.4 79.8V81.5C82.4 82.6 81.5 83.4 80.4 83.2C69.8 81.2 59.5 82.5 50 89.2Z"
        fill="#0A2558"
      />

      {/* Open book left page */}
      <path
        d="M49.2 83.6C41.4 77.8 32.8 76.2 23.4 77.8L25.9 66.8C33.8 64.9 42.4 66.8 49.2 73.2V83.6Z"
        fill={`url(#${pageLeftId})`}
        stroke="#0A2558"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Open book right page */}
      <path
        d="M50.8 83.6C58.6 77.8 67.2 76.2 76.6 77.8L74.1 66.8C66.2 64.9 57.6 66.8 50.8 73.2V83.6Z"
        fill={`url(#${pageRightId})`}
        stroke="#0A2558"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Subtle page lines for crisp vector detail */}
      <path
        d="M29.5 70.2C35.2 69.1 40.6 70.3 45.2 73.6M28.6 74.1C34.4 73 40 74.2 44.8 77.4"
        stroke="#0066FF"
        strokeOpacity="0.35"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M70.5 70.2C64.8 69.1 59.4 70.3 54.8 73.6M71.4 74.1C65.6 73 60 74.2 55.2 77.4"
        stroke="#0066FF"
        strokeOpacity="0.35"
        strokeWidth="1.1"
        strokeLinecap="round"
      />

      {/* Center book spine accent */}
      <path
        d="M50 73.2V84.6"
        stroke="#0066FF"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Dynamic golden-amber curved swoosh rising across the "A" */}
      <path
        d="M9.5 64.5C28.5 55.8 55.5 43.2 80.5 21.8C81.1 21.3 81.9 22 81.4 22.7C61.2 50.2 34.4 63.6 9.8 65.8C8.9 65.9 8.7 64.9 9.5 64.5Z"
        fill={`url(#${swooshGradId})`}
      />

      {/* Crisp 4-point gold star at top right */}
      <path
        d="M84.5 5.5L86.8 12.7L94 15L86.8 17.3L84.5 24.5L82.2 17.3L75 15L82.2 12.7L84.5 5.5Z"
        fill={`url(#${starGradId})`}
      />
    </svg>
  );
};

export const Logo: React.FC<LogoProps> = ({
  showTagline = false,
  iconOnly = false,
  variant = 'dark',
  size = 'md',
  className = '',
}) => {
  const isLight = variant === 'light';

  const dims = {
    sm: { icon: 34, wordSize: '1.22rem', tagSize: '0.5rem', lineW: '8px', tagGap: '4px', tagMargin: '4px', tagTrack: '0.015em' },
    md: { icon: 42, wordSize: '1.5rem', tagSize: '0.6rem', lineW: '18px', tagGap: '5px', tagMargin: '5px', tagTrack: '0.03em' },
    lg: { icon: 54, wordSize: '2rem', tagSize: '0.68rem', lineW: '24px', tagGap: '5px', tagMargin: '6px', tagTrack: '0.03em' },
  }[size];

  const aspirColor = isLight ? '#FFFFFF' : '#0A2558';
  const hubColor = '#0066FF';
  const tagColor = isLight ? '#CBD5E1' : '#475569';
  const lineColor = isLight ? 'rgba(203, 213, 225, 0.55)' : 'rgba(10, 37, 88, 0.28)';

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`.trim()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.375rem',
        lineHeight: 1.2,
        textDecoration: 'none',
        userSelect: 'none',
      }}
    >
      <AspirHubIcon size={dims.icon} />
      {!iconOnly && (
        <span
          className="flex flex-col items-start text-left"
          style={{
            display: 'inline-flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            textAlign: 'left',
          }}
        >
          <span
            style={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontSize: dims.wordSize,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              lineHeight: 1.18,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ color: aspirColor }}>Aspir</span>
            <span style={{ color: hubColor }}>Hub</span>
          </span>
          {showTagline && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: dims.tagGap,
                marginTop: dims.tagMargin,
                whiteSpace: 'nowrap',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  width: dims.lineW,
                  height: '1px',
                  backgroundColor: lineColor,
                }}
              />
              <span
                className="italic"
                style={{
                  fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
                  fontSize: dims.tagSize,
                  fontWeight: 600,
                  fontStyle: 'italic',
                  letterSpacing: dims.tagTrack,
                  color: tagColor,
                  lineHeight: 1.25,
                }}
              >
                A Central Platform for Aspirants
              </span>
              <span
                style={{
                  display: 'inline-block',
                  width: dims.lineW,
                  height: '1px',
                  backgroundColor: lineColor,
                }}
              />
            </span>
          )}
        </span>
      )}
    </span>
  );
};

export default Logo;
