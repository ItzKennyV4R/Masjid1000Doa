/**
 * Minimalist 90px Semi-Transparent Corner Minimap
 * Hidden by default; toggled from Menu. Shows hall outline + one gold player dot, zero labels.
 */
import { useEffect, useRef } from 'react';
import { MinimapSnapshot } from '../mosque/engine';

interface MinimapProps {
  getSnapshot: () => MinimapSnapshot | null;
}

export function Minimap({ getSnapshot }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (now - lastDraw < 70) return;
      lastDraw = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const snap = getSnapshot();
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const pad = 10;
      const mapX = (wx: number) => pad + ((wx + 10.5) / 21) * (w - pad * 2);
      const mapZ = (wz: number) => pad + ((wz + 11) / 26) * (h - pad * 2);

      // Subtle hall outline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        mapX(-10.2),
        mapZ(-10.6),
        mapX(10.2) - mapX(-10.2),
        mapZ(10.6) - mapZ(-10.6),
      );

      // Tiny gold mihrab tick at top center
      ctx.fillStyle = 'rgba(212, 175, 55, 0.75)';
      ctx.fillRect(mapX(0) - 4, mapZ(-10.6) - 1.5, 8, 3);

      // Player gold dot (no labels)
      if (snap) {
        const px = mapX(snap.x);
        const pz = mapZ(snap.z);
        const dirX = -Math.sin(snap.yaw);
        const dirY = -Math.cos(snap.yaw);
        const angle = Math.atan2(dirY, dirX);

        ctx.save();
        ctx.translate(px, pz);
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(212, 175, 55, 0.28)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 14, -0.45, 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(px, pz, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#d4af37';
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [getSnapshot]);

  return (
    <div className="ui-glass w-[90px] h-[90px] rounded-xl overflow-hidden flex items-center justify-center pointer-events-none select-none animate-fade-in">
      <canvas ref={canvasRef} width={90} height={90} aria-label="Minimap" />
    </div>
  );
}
