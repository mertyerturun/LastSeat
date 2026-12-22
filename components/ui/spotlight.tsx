import { cn } from '@/lib/utils';
export function Spotlight({ className, fill = 'white' }: { className?: string; fill?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1300 500"
      preserveAspectRatio="none"
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
    >
      <defs>
        <linearGradient id="beam" x1=".4" y1="0" x2=".6" y2="1">
          <stop stopColor={fill} stopOpacity=".32" />
          <stop offset="1" stopColor={fill} stopOpacity="0" />
        </linearGradient>
        <filter id="soft">
          <feGaussianBlur stdDeviation="30" />
        </filter>
      </defs>
      <g filter="url(#soft)" fill="url(#beam)">
        <path d="M570 -80H855L1290 530H770Z" />
        <path d="M610 -110H690L850 490H690Z" />
      </g>
    </svg>
  );
}
