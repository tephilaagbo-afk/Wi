import { useId } from 'react';
import type { Shape } from '../types';
import { FLAGS } from '../data/flags';

function renderShapes(shapes: Shape[], keyPrefix = 's'): JSX.Element[] {
  return shapes.map((sh, i) => {
    const key = `${keyPrefix}${i}`;
    switch (sh.t) {
      case 'r':
        return <rect key={key} x={sh.x} y={sh.y} width={sh.w} height={sh.h} fill={sh.c} />;
      case 'c':
        return <circle key={key} cx={sh.x} cy={sh.y} r={sh.r} fill={sh.c} stroke={sh.s} strokeWidth={sh.sw} />;
      case 'p':
        return <path key={key} d={sh.d} fill={sh.c} stroke={sh.s} strokeWidth={sh.sw} />;
      case 'x':
        return (
          <text key={key} x={sh.x} y={sh.y} fontSize={sh.fs} fill={sh.c} fontFamily="Arial, sans-serif">
            {sh.ch}
          </text>
        );
      case 'g':
        return (
          <g key={key} transform={sh.transform}>
            {renderShapes(sh.shapes, key + '-')}
          </g>
        );
    }
  });
}

interface Props {
  flagId: string;
  className?: string;
  /** drapeau qui flotte (en-tête). Sinon rendu statique (cartes). */
  animated?: boolean;
}

export default function FlagView({ flagId, className = '', animated = false }: Props) {
  const flag = FLAGS[flagId];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!flag) return <div className={`bg-slate-600 ${className}`} />;

  if (!animated) {
    return (
      <svg viewBox="0 0 90 60" className={`rounded-sm shadow ring-1 ring-black/30 ${className}`} role="img" aria-label={`Drapeau ${flagId}`}>
        {renderShapes(flag.shapes)}
      </svg>
    );
  }

  const slices = 18;
  const w = 90 / slices;
  return (
    <svg viewBox="-2 -4 94 68" className={`drop-shadow-xl ${className}`} role="img" aria-label={`Drapeau ${flagId}`}>
      <defs>
        <g id={`flag${uid}`}>{renderShapes(flag.shapes)}</g>
        <linearGradient id={`shade${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.5" stopColor="#000" stopOpacity="0.2" />
          <stop offset="0.75" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      {Array.from({ length: slices }, (_, i) => (
        <g key={i} className="wave-slice" style={{ animationDelay: `${-i * 0.1}s` }}>
          <svg x={i * w} y={0} width={w + 0.3} height={60} viewBox={`${i * w} 0 ${w + 0.3} 60`} overflow="hidden">
            <use href={`#flag${uid}`} />
          </svg>
        </g>
      ))}
      <rect x="-30" y="0" width="150" height="60" fill={`url(#shade${uid})`} className="shade-move" style={{ mixBlendMode: 'soft-light' }} />
      {/* hampe */}
      <rect x="-2.6" y="-4" width="2.6" height="68" rx="1.2" fill="#d9c27a" />
    </svg>
  );
}
