export default function Logo({ compact = false, size = 'md' }) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} rounded-xl bg-gradient-to-br from-[#16C784] via-[#10B981] to-[#0D9488] p-[1.5px] shadow-glow shrink-0`}
      >
        <div className="w-full h-full rounded-[10px] bg-[#101827] flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
            <path
              d="M4 17L9.5 11.5L13 15L20 7"
              stroke="#16C784"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 7H20V11.5"
              stroke="#16C784"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="4" cy="17" r="1.6" fill="#F5F7FA" />
          </svg>
        </div>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className={`${textSize} font-display font-extrabold tracking-tight text-[var(--text)]`}>
            ARTH<span className="text-[#16C784]">X</span>
          </span>
          <span className="text-[10px] font-medium tracking-[0.16em] uppercase text-[var(--text-muted)] mt-0.5">
            Market Platform
          </span>
        </div>
      )}
    </div>
  );
}
