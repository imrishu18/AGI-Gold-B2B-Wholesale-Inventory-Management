import { User } from 'lucide-react';

export function Avatar({
  src,
  alt,
  fallback,
  className = '',
}: {
  src?: string;
  alt?: string;
  fallback?: string;
  className?: string;
}) {
  return (
    <div
      className={`relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full bg-slate-100 ${className}`}
    >
      {src ? (
        <img className="aspect-square h-full w-full object-cover" src={src} alt={alt || ''} />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-slate-500 text-sm font-medium">
          {fallback ? fallback.slice(0, 2).toUpperCase() : <User className="h-5 w-5" />}
        </div>
      )}
    </div>
  );
}
