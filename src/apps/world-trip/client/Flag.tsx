import { flagOf, type FlagShape } from '../data/flags';
import './flag.css';

function Shape({ shape }: { shape: FlagShape }) {
  switch (shape.t) {
    case 'r':
      return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.f} />;
    case 'c':
      return (
        <circle
          cx={shape.x}
          cy={shape.y}
          r={shape.r}
          fill={shape.f}
          stroke={shape.s}
          strokeWidth={shape.sw}
        />
      );
    default: {
      const p = <path d={shape.d} fill={shape.f} stroke={shape.s} strokeWidth={shape.sw} />;
      if (shape.m === undefined) return p;
      return (
        <>
          {p}
          <path
            d={shape.d}
            fill={shape.f}
            stroke={shape.s}
            strokeWidth={shape.sw}
            transform={`matrix(-1 0 0 1 ${shape.m * 2} 0)`}
          />
        </>
      );
    }
  }
}

/**
 * A country's flag (ENH-0050), drawn as inline SVG from `data/flags.ts`: no image files, no
 * external requests. With `label` it is an image with that text alternative (the country name in
 * the explanation, "The flag to guess" in a question); without it, it is decorative and the
 * surrounding control names it (an answer button is "Flag 2", never the country).
 */
export function Flag({
  code,
  label,
  className,
}: {
  code: string;
  label?: string;
  className?: string;
}) {
  const spec = flagOf(code);
  if (!spec) return null;
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true } as const);
  return (
    <svg
      className={`wt-flag${className ? ` ${className}` : ''}`}
      viewBox={`0 0 ${spec.w} ${spec.h}`}
      // The size attributes give the aspect ratio; CSS sets the real size (no inline style: CSP).
      width={spec.w}
      height={spec.h}
      focusable="false"
      {...a11y}
    >
      {spec.shapes.map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </svg>
  );
}
