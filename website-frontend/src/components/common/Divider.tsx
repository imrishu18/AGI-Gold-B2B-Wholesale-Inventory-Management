export function Divider({ className = '' }: { className?: string }) {
  return (
    <hr
      className={`border-t border-border-default my-4 ${className}`}
      aria-orientation="horizontal"
    />
  );
}
