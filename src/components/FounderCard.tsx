import { useState } from 'react';
import { Crown, Download, ShieldCheck } from 'lucide-react';
import type { GameLicense } from '../game/types';

interface FounderCardProps {
  ownerName: string;
  license: GameLicense;
}

function formatIssueDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Verified Owner';
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function FounderCard({ ownerName, license }: FounderCardProps) {
  const [downloading, setDownloading] = useState(false);

  const displayName = ownerName.trim() || 'Founding Owner';
  const issueDate = formatIssueDate(license.purchasedAtMs);

  const handleDownloadCard = () => {
    setDownloading(true);
    try {
      const width = 1080;
      const height = 620;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Obsidian luxury backdrop
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#090C11');
      bg.addColorStop(0.5, '#12161E');
      bg.addColorStop(1, '#080B0F');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle warm gold corner sheen
      const glow = ctx.createRadialGradient(width - 140, 120, 10, width - 140, 120, 420);
      glow.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
      glow.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Blurred diagonal "SUNLINE CITY" gaming watermark running left-to-right across background
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-0.24);
      try {
        ctx.filter = 'blur(3px)';
      } catch {
        // Older browsers ignore ctx.filter gracefully
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'italic 800 124px "Barlow Condensed", "Impact", "Manrope", sans-serif';
      ctx.fillStyle = 'rgba(243, 223, 154, 0.05)';
      ctx.fillText('SUNLINE CITY', -40, -185);
      ctx.fillText('SUNLINE CITY', 40, 185);
      ctx.fillStyle = 'rgba(243, 223, 154, 0.13)';
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.18)';
      ctx.lineWidth = 2;
      ctx.fillText('SUNLINE CITY', 0, 0);
      ctx.strokeText('SUNLINE CITY', 0, 0);
      try {
        ctx.filter = 'none';
      } catch {
        // Ignore
      }
      ctx.restore();

      // Outer brushed gold frame
      const borderGrad = ctx.createLinearGradient(0, 0, width, height);
      borderGrad.addColorStop(0, '#F3DF9A');
      borderGrad.addColorStop(0.5, '#C89B2D');
      borderGrad.addColorStop(1, '#8F6B1A');
      drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 26);
      ctx.lineWidth = 3;
      ctx.strokeStyle = borderGrad;
      ctx.stroke();

      // Inner hairline frame
      drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 18);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(243, 223, 154, 0.28)';
      ctx.stroke();

      // Top left emblem (stylized sunset circle + horizon stripes)
      const ex = 112;
      const ey = 116;
      const sunGrad = ctx.createLinearGradient(ex, ey - 32, ex, ey + 32);
      sunGrad.addColorStop(0, '#F3DF9A');
      sunGrad.addColorStop(0.55, '#E5A93B');
      sunGrad.addColorStop(1, '#E85D2A');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(ex, ey, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0D1118';
      ctx.fillRect(ex - 32, ey + 6, 64, 5);
      ctx.fillRect(ex - 32, ey + 16, 64, 4);

      // Brand header
      ctx.fillStyle = '#F3DF9A';
      ctx.font = '700 22px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SUNLINE CITY', 162, 110);
      ctx.fillStyle = '#9AA7B8';
      ctx.font = '500 17px "Manrope", sans-serif';
      ctx.fillText('FOUNDERS EDITION  ·  PRIVATE MEMBERSHIP', 162, 138);

      // Top right badge
      ctx.textAlign = 'right';
      ctx.fillStyle = '#D4AF37';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillText('LIFETIME OWNER', width - 82, 116);
      ctx.fillStyle = '#9AA7B8';
      ctx.font = '500 15px "IBM Plex Mono", monospace';
      ctx.fillText('VERIFIED EDITION', width - 82, 140);

      // Divider rule
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(82, 188);
      ctx.lineTo(width - 82, 188);
      ctx.stroke();

      // Member name centerpiece
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9AA7B8';
      ctx.font = '500 16px "IBM Plex Mono", monospace';
      ctx.fillText('FOUNDING OWNER', 82, 266);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 60px "Barlow Condensed", "Manrope", sans-serif';
      ctx.fillText(displayName.toUpperCase().slice(0, 26), 82, 336);

      ctx.fillStyle = '#D4AF37';
      ctx.font = '500 22px "Manrope", sans-serif';
      ctx.fillText('All Sunline Browser Games · Gold VIP & Exclusive Finishes', 82, 382);

      // Footer metadata grid
      const metaY = 496;
      ctx.fillStyle = '#9AA7B8';
      ctx.font = '500 14px "IBM Plex Mono", monospace';
      ctx.fillText('OWNERSHIP ID', 82, metaY);
      ctx.fillText('ISSUED', 460, metaY);
      ctx.fillText('STATUS', 740, metaY);

      ctx.fillStyle = '#F3DF9A';
      ctx.font = '600 24px "IBM Plex Mono", monospace';
      ctx.fillText(license.orderCode, 82, metaY + 34);
      ctx.fillStyle = '#F1F5F9';
      ctx.fillText(issueDate.toUpperCase(), 460, metaY + 34);
      ctx.fillStyle = '#34D399';
      ctx.fillText('ACTIVE · ∞', 740, metaY + 34);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `sunline-city-founder-${license.orderCode.toLowerCase()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#D4AF37]/50 bg-gradient-to-br from-[#0A0E14] via-[#141923] to-[#090C11] p-6 sm:p-8 shadow-2xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-[#D4AF37]/15 blur-3xl"
      />
      {/* Blurred diagonal gaming-style SUNLINE CITY watermark running left-to-right */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 overflow-hidden flex items-center justify-center"
      >
        <div className="-rotate-[14deg] flex flex-col items-center justify-center gap-6 whitespace-nowrap">
          <span className="font-display font-extrabold italic uppercase text-5xl sm:text-7xl tracking-[0.16em] text-[#F3DF9A]/[0.05] blur-[2.5px] -translate-x-8">
            SUNLINE CITY
          </span>
          <span className="font-display font-extrabold italic uppercase text-6xl sm:text-8xl tracking-[0.18em] text-[#F3DF9A]/[0.12] blur-[1.5px] drop-shadow-[0_0_24px_rgba(212,175,55,0.28)]">
            SUNLINE CITY
          </span>
          <span className="font-display font-extrabold italic uppercase text-5xl sm:text-7xl tracking-[0.16em] text-[#F3DF9A]/[0.05] blur-[2.5px] translate-x-8">
            SUNLINE CITY
          </span>
        </div>
      </div>
      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono-num uppercase tracking-wider text-[#F3DF9A] font-semibold">
              <Crown className="w-4 h-4 text-[#D4AF37]" />
              Sunline City · Founders Edition
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#34D399] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              Verified Lifetime Owner
            </span>
          </div>

          <div>
            <div className="text-xs text-[#9AA7B8] uppercase tracking-wider">Founding Owner</div>
            <h3 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F8FAFC] truncate mt-0.5">
              {displayName}
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-3 pt-2 border-t border-[#D4AF37]/20 text-xs">
            <div>
              <div className="text-[#9AA7B8]">Ownership ID</div>
              <div className="font-mono-num text-sm font-semibold text-[#F3DF9A] mt-0.5">
                {license.orderCode}
              </div>
            </div>
            <div>
              <div className="text-[#9AA7B8]">Issued</div>
              <div className="font-mono-num text-sm font-medium text-[#F1F5F9] mt-0.5">
                {issueDate}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[#9AA7B8]">Edition Privileges</div>
              <div className="text-sm font-medium text-[#E5A93B] mt-0.5">
                All Studio Browser Games · Gold VIP
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadCard}
            className="px-5 py-3 bg-gradient-to-r from-[#D4AF37] to-[#E5A93B] hover:from-[#E5C14F] hover:to-[#F3DF9A] text-[#0B0F14] text-sm font-bold rounded-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Preparing Card...' : 'Download Owner Card'}
          </button>
          <span className="text-[11px] text-[#9AA7B8] text-center lg:text-right">
            Share your Black &amp; Gold membership card on Instagram or WhatsApp.
          </span>
        </div>
      </div>
    </div>
  );
}
