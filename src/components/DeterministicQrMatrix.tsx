/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';

interface DeterministicQrMatrixProps {
  value: string;
  sizePx?: number;
  label?: string;
}

export default function DeterministicQrMatrix({
  value,
  sizePx = 96,
  label,
}: DeterministicQrMatrixProps) {
  const matrixSize = 21;

  const filledCells = useMemo(() => {
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const inFinder = (r: number, c: number, top: number, left: number) => {
      const dr = r - top;
      const dc = c - left;
      if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return null;
      if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
      if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
      return false;
    };

    for (let r = 0; r < matrixSize; r++) {
      for (let c = 0; c < matrixSize; c++) {
        const f1 = inFinder(r, c, 0, 0);
        if (f1 !== null) {
          grid.push(f1);
          continue;
        }
        const f2 = inFinder(r, c, 0, matrixSize - 7);
        if (f2 !== null) {
          grid.push(f2);
          continue;
        }
        const f3 = inFinder(r, c, matrixSize - 7, 0);
        if (f3 !== null) {
          grid.push(f3);
          continue;
        }
        // Timing strips
        if (r === 6 || c === 6) {
          grid.push((r + c) % 2 === 0);
          continue;
        }
        const seedMix = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
        const charMix = value.charCodeAt((r * matrixSize + c) % Math.max(1, value.length)) || 0;
        grid.push(((seedMix ^ charMix) & 1) === 1);
      }
    }
    return grid;
  }, [value]);

  return (
    <div className="inline-flex flex-col items-center gap-1 bg-white p-2 rounded-lg border border-slate-300 shadow-sm">
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${matrixSize} ${matrixSize}`}
        role="img"
        aria-label={label || `QR code for ${value}`}
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={matrixSize} height={matrixSize} fill="#ffffff" />
        {filledCells.map((on, idx) => {
          if (!on) return null;
          const r = Math.floor(idx / matrixSize);
          const c = idx % matrixSize;
          return <rect key={idx} x={c} y={r} width={1} height={1} fill="#0f172a" />;
        })}
      </svg>
      {label && (
        <span className="text-[9px] font-mono font-bold text-slate-800 tracking-tight truncate max-w-[120px]">
          {label}
        </span>
      )}
    </div>
  );
}
