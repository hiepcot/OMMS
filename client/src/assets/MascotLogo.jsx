/**
 * MascotLogo — MASCOT® WORKWEAR brand mark as an inline SVG component.
 * Props:
 *   size    — 'sm' | 'md' | 'lg'  (default: 'md')
 *   variant — 'full' | 'icon'     (default: 'full')
 */
export default function MascotLogo({ size = 'md', variant = 'full', style = {} }) {
  const dims = {
    sm: { w: 110, h: 48, fs1: 14, fs2: 13.5 },
    md: { w: 160, h: 70, fs1: 21, fs2: 20 },
    lg: { w: 220, h: 96, fs1: 29, fs2: 27.5 },
  }[size] || { w: 160, h: 70, fs1: 21, fs2: 20 };

  if (variant === 'icon') {
    // Square badge — just the "M" letter
    return (
      <svg
        width={dims.h}
        height={dims.h}
        viewBox="0 0 70 70"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'inline-block', flexShrink: 0, ...style }}
        aria-label="MASCOT WORKWEAR"
      >
        <rect width="70" height="70" fill="#000000" rx="6" />
        <text
          x="50%"
          y="54%"
          dominantBaseline="middle"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="'Arial Black', 'Arial', sans-serif"
          fontWeight="900"
          fontSize="40"
          letterSpacing="-1"
        >
          M
        </text>
      </svg>
    );
  }

  return (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox={`0 0 ${dims.w} ${dims.h}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'inline-block', flexShrink: 0, ...style }}
      aria-label="MASCOT WORKWEAR"
    >
      {/* Black background */}
      <rect width={dims.w} height={dims.h} fill="#000000" rx="6" />

      {/* MASCOT® */}
      <text
        x={dims.w / 2}
        y={dims.h * 0.42}
        dominantBaseline="middle"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="'Arial Black', 'Arial', 'Helvetica Neue', sans-serif"
        fontWeight="900"
        fontSize={dims.fs1}
        letterSpacing="1.5"
      >
        MASCOT®
      </text>

      {/* WORKWEAR */}
      <text
        x={dims.w / 2}
        y={dims.h * 0.72}
        dominantBaseline="middle"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="'Arial Black', 'Arial', 'Helvetica Neue', sans-serif"
        fontWeight="900"
        fontSize={dims.fs2}
        letterSpacing="2"
      >
        WORKWEAR
      </text>
    </svg>
  );
}
