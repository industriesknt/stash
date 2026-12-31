type P = { size?: number }
const base = (size = 22) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })

export const HomeIcon = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 11.5 12 4.5l8 7" /><path d="M6.5 10.5V19h11v-8.5" /></svg>
)
export const TargetIcon = ({ size }: P) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="3" /></svg>
)
export const CalendarIcon = ({ size }: P) => (
  <svg {...base(size)}><rect x="4" y="6" width="16" height="14" rx="3" /><path d="M8 3.5v4M16 3.5v4M4 11h16" /></svg>
)
export const SettingsIcon = ({ size }: P) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" /></svg>
)
export const CheckIcon = ({ size = 16 }: P) => (
  <svg {...base(size)} strokeWidth={2.4}><path d="M5 12.5 9.5 17 19 7" /></svg>
)
export const ArrowIcon = ({ size = 22 }: P) => (
  <svg {...base(size)} strokeWidth={2}><path d="M5 12h13M13 6.5 18.5 12 13 17.5" /></svg>
)
export const PlusIcon = ({ size = 22 }: P) => (
  <svg {...base(size)} strokeWidth={2}><path d="M12 5v14M5 12h14" /></svg>
)
export const GoalGlyph = ({ name, size = 20 }: { name: string; size?: number }) => {
  const common = base(size)
  switch (name) {
    case 'car':
      return <svg {...common}><path d="M4 15h16M6.5 15v2M17.5 15v2M5.5 15l1.2-4.5A2 2 0 0 1 8.6 9h6.8a2 2 0 0 1 1.9 1.5L18.5 15" /><circle cx="8" cy="15" r="0.6" /><circle cx="16" cy="15" r="0.6" /></svg>
    case 'beach':
      return <svg {...common}><path d="M3.5 19h17" /><path d="M6 19c0-4 2.5-7 6-7s6 3 6 7" /><path d="M12 12V6M9.5 6h5" /></svg>
    case 'gift':
      return <svg {...common}><rect x="4" y="9.5" width="16" height="10" rx="2.5" /><path d="M4 13.5h16M12 9.5V19.5" /><path d="M9.2 9.5a2.2 2.2 0 1 1 2.8-2.6 2.2 2.2 0 1 1 2.8 2.6" /></svg>
    case 'shield':
      return <svg {...common}><path d="M12 4 19 6.5v5.2c0 4-3 6.8-7 8.3-4-1.5-7-4.3-7-8.3V6.5L12 4Z" /></svg>
    case 'wallet':
      return <svg {...common}><rect x="3.5" y="7" width="17" height="12" rx="3" /><path d="M3.5 10.5h17M16.5 14.5h.01" /></svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="3" /></svg>
  }
}
