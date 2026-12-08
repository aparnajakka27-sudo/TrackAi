export function BrandLogo({
  compact = false,
  size = 'md',
  tone = 'auto',
}: {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'auto' | 'light';
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  const titleColor = tone === 'light' ? '#F7F7FC' : 'var(--text)';
  const subColor = tone === 'light' ? '#B7A6FF' : 'var(--muted)';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${iconSize} relative flex shrink-0 items-center justify-center rounded-xl shadow-sm`}
        style={{
          background: 'linear-gradient(135deg, #282552 0%, #8065FF 62%, #27DCC0 100%)',
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white" aria-hidden="true">
          <path
            d="M4.5 8.5V6.5C4.5 5.4 5.4 4.5 6.5 4.5H8.5M15.5 4.5H17.5C18.6 4.5 19.5 5.4 19.5 6.5V8.5M19.5 15.5V17.5C19.5 18.6 18.6 19.5 17.5 19.5H15.5M8.5 19.5H6.5C5.4 19.5 4.5 18.6 4.5 17.5V15.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="1.2" fill="#27DCC0" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className="font-heading text-[17px] font-extrabold tracking-tight"
            style={{ color: titleColor }}
          >
            TRACE <span style={{ color: '#27DCC0' }}>AI</span>
          </span>
          <span
            className="text-[10px] font-semibold tracking-wider uppercase mt-0.5"
            style={{ color: subColor }}
          >
            Vision Recovery
          </span>
        </span>
      )}
    </span>
  );
}
