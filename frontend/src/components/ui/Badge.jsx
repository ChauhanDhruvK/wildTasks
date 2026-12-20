const tones = {
  neutral: 'bg-slate-100 text-slate-700',
  green: 'bg-[#e4f6ec] text-[#12653f]',
  blue: 'bg-blue-50 text-blue-800',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-800',
}

export default function Badge({ tone = 'neutral', children }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone] ?? tones.neutral}`}>
    {children}
  </span>
}
