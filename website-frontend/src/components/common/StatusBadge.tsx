interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  icon?: React.ReactNode;
}

export function StatusBadge({
  children,
  status,
  icon,
  className = '',
  ...props
}: StatusBadgeProps) {
  const base = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium';
  const variants = {
    neutral: 'bg-slate-100 text-slate-800',
    success: 'bg-green-100 text-green-800',
    warning: 'bg-amber-100 text-amber-800',
    danger: 'bg-red-100 text-red-800',
    info: 'bg-sky-100 text-sky-800',
  };

  return (
    <span className={`${base} ${variants[status]} ${className}`} {...props}>
      {icon && <span className="h-3.5 w-3.5 flex items-center justify-center">{icon}</span>}
      {children}
    </span>
  );
}
