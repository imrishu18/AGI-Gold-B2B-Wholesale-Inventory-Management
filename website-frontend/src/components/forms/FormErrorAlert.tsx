import { AlertTriangle } from 'lucide-react';

export function FormErrorAlert({ message, title = 'Submission Failed' }: { message?: string | null; title?: string }) {
  if (!message) return null;
  return (
    <div className="p-4 mb-6 border rounded-md bg-red-50 text-red-800 border-red-200 flex items-start gap-3" role="alert">
      <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
      <div>
        <h4 className="text-sm font-semibold mb-1">{title}</h4>
        <p className="text-sm">{message}</p>
      </div>
    </div>
  );
}
