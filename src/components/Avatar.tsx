import { useState } from 'react';
import { avatarTone, getInitials, safeHref } from '../lib/format.ts';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  liveRing?: boolean;
  upcomingRing?: boolean;
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({
  name,
  src,
  size = 'md',
  liveRing = false,
  upcomingRing = false,
  online = false,
  className = '',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = safeHref(src);

  const ringClass = liveRing
    ? 'p-[2.5px] bg-gradient-to-tr from-[#E1497A] via-[#5B3FD9] to-[#D4941A]'
    : upcomingRing
      ? 'p-[2px] bg-[#5B3FD9]/70 dark:bg-[#8E75F5]/70'
      : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div className={`rounded-full ${ringClass}`}>
        <div
          className={`${SIZE_MAP[size]} rounded-full overflow-hidden flex items-center justify-center font-display font-semibold select-none ${
            liveRing || upcomingRing ? 'ring-2 ring-white dark:ring-[#171522]' : ''
          } ${safeSrc && !failed ? 'bg-[#EFEAFE] dark:bg-[#2A224A]' : avatarTone(name)}`}
        >
          {safeSrc && !failed ? (
            <img
              src={safeSrc}
              alt={name}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{getInitials(name)}</span>
          )}
        </div>
      </div>

      {liveRing && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded text-[9px] font-semibold tracking-wide bg-[#E1497A] text-white leading-tight ring-2 ring-white dark:ring-[#171522] whitespace-nowrap">
          LIVE
        </span>
      )}

      {!liveRing && online && (
        <span
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#14A383] ring-2 ring-white dark:ring-[#171522]"
          aria-label="Online"
        />
      )}
    </div>
  );
}
