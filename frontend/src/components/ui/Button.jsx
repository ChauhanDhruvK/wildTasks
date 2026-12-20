import LoadingSpinner from './LoadingSpinner'

const styles = {
  primary: 'bg-primary text-white hover:bg-forest',
  secondary: 'bg-white text-ink ring-1 ring-inset ring-line hover:bg-surface',
  danger: 'bg-red-700 text-white hover:bg-red-800',
  ghost: 'text-muted hover:bg-surface hover:text-ink',
}

export default function Button({ children, type = 'button', variant = 'primary', loading, disabled,
  className = '', ...props }) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold
        transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant] ?? styles.primary} ${className}`}
      {...props}>
      {loading && <LoadingSpinner />}
      {children}
    </button>
  )
}
