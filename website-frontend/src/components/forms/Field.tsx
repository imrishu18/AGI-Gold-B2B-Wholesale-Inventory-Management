export function Field({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`flex flex-col space-y-1.5 ${className}`}>{children}</div>;
}

interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export function Label({ children, className = '', required, ...props }: LabelProps) {
  return (
    <label className={`text-sm font-medium text-text-primary ${className}`} {...props}>
      {children}
      {required && (
        <span className="text-danger ml-1" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

export function FieldHint({
  children,
  id,
  className = '',
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}) {
  if (!children) return null;
  return (
    <p id={id} className={`text-xs text-text-muted ${className}`}>
      {children}
    </p>
  );
}

export function FieldError({
  children,
  id,
  className = '',
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}) {
  if (!children) return null;
  return (
    <p id={id} className={`text-xs text-danger font-medium ${className}`} role="alert">
      {children}
    </p>
  );
}
