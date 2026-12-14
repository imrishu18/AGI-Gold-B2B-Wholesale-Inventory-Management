import { useCallback, useState, useEffect, useRef } from 'react';
import { UploadCloud, X, File as FileIcon, Image as ImageIcon } from 'lucide-react';
import { IconButton } from '../common/IconButton';

export interface FileSelectorProps {
  id?: string;
  multiple?: boolean;
  accept?: string[];
  maxSizeMB?: number;
  maxFiles?: number;
  disabled?: boolean;
  onSelect: (files: File[]) => void;
  value?: File[];
}

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(1) + ' KB';
  return (kb / 1024).toFixed(1) + ' MB';
}

const isDuplicateFile = (f1: File, f2: File) =>
  f1.name === f2.name &&
  f1.size === f2.size &&
  f1.type === f2.type &&
  f1.lastModified === f2.lastModified;

export function FileSelector({
  id,
  multiple = false,
  accept,
  maxSizeMB,
  maxFiles,
  disabled = false,
  onSelect,
  value,
}: FileSelectorProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<{ file: File; previewUrl?: string }[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedFilesRef = useRef(selectedFiles);
  useEffect(() => {
    selectedFilesRef.current = selectedFiles;
  }, [selectedFiles]);

  useEffect(() => {
    return () => {
      selectedFilesRef.current.forEach((sf) => {
        if (sf.previewUrl) {
          URL.revokeObjectURL(sf.previewUrl);
        }
      });
    };
  }, []);

  useEffect(() => {
    if (value !== undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedFiles((prev) => {
        const updated: { file: File; previewUrl?: string }[] = [];
        for (const f of value) {
          const existing = prev.find((p) => isDuplicateFile(p.file, f));
          if (existing) {
            updated.push(existing);
          } else {
            let previewUrl: string | undefined;
            if (f.type.startsWith('image/')) {
              previewUrl = URL.createObjectURL(f);
            }
            updated.push({ file: f, previewUrl });
          }
        }
        prev.forEach((p) => {
          if (p.previewUrl && !updated.some((u) => u.previewUrl === p.previewUrl)) {
            URL.revokeObjectURL(p.previewUrl);
          }
        });
        return updated;
      });
    }
  }, [value]);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (disabled) return;
      setError(null);
      if (!files || files.length === 0) return;

      const newFiles = Array.from(files);

      // Count validation
      if (!multiple && newFiles.length > 1) {
        setError('Only one file is allowed.');
        return;
      }

      let hasDuplicates = false;
      const validFiles: { file: File; previewUrl?: string }[] = [];

      for (const file of newFiles) {
        if (
          selectedFiles.some((sf) => isDuplicateFile(sf.file, file)) ||
          validFiles.some((vf) => isDuplicateFile(vf.file, file))
        ) {
          hasDuplicates = true;
          continue;
        }

        // MIME validation
        if (accept && accept.length > 0) {
          const fileExt = '.' + file.name.split('.').pop()?.toLowerCase();
          const isValid = accept.some((type) => {
            if (type.startsWith('.')) return fileExt === type.toLowerCase();
            if (type.endsWith('/*')) return file.type.startsWith(type.replace('/*', ''));
            return file.type === type;
          });
          if (!isValid) {
            setError(`File type not allowed: ${file.name}`);
            continue;
          }
        }

        // Size validation
        if (maxSizeMB && file.size > maxSizeMB * 1024 * 1024) {
          setError(`File too large: ${file.name}. Max ${maxSizeMB}MB.`);
          continue;
        }

        let previewUrl: string | undefined;
        if (file.type.startsWith('image/')) {
          previewUrl = URL.createObjectURL(file);
        }
        validFiles.push({ file, previewUrl });
      }

      if (multiple && maxFiles && selectedFiles.length + validFiles.length > maxFiles) {
        setError(`Maximum of ${maxFiles} files allowed.`);
        return;
      }

      if (validFiles.length > 0) {
        const updated = multiple ? [...selectedFiles, ...validFiles] : validFiles;
        setSelectedFiles(updated);
        onSelect(updated.map((f) => f.file));
      }

      if (hasDuplicates && validFiles.length === 0 && !error) {
        setError('Duplicate files were ignored.');
      } else if (hasDuplicates) {
        setError('Duplicate files were ignored.');
      }
    },
    [accept, maxSizeMB, maxFiles, multiple, onSelect, selectedFiles, disabled, error]
  );

  const removeFile = (index: number) => {
    if (disabled) return;
    const toRemove = selectedFiles[index];
    if (toRemove.previewUrl) {
      URL.revokeObjectURL(toRemove.previewUrl);
    }
    const updated = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(updated);
    onSelect(updated.map((f) => f.file));
  };

  return (
    <div className="w-full">
      <div
        className={`relative flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-lg transition-colors ${
          disabled
            ? 'opacity-50 cursor-not-allowed bg-slate-50 border-border-default'
            : dragActive
            ? 'border-primary bg-sky-50'
            : 'border-border-default bg-surface hover:bg-slate-50'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => {
          if (!disabled) setDragActive(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (!disabled) {
            setDragActive(false);
            handleFiles(e.dataTransfer.files);
          }
        }}
      >
        <UploadCloud className="h-8 w-8 text-slate-400 mb-2" />
        <p className="text-sm text-text-primary font-medium mb-1">Drag and drop files here</p>
        <p className="text-xs text-text-muted mb-4">or click to browse</p>

        <label className="cursor-pointer">
          <span className={`inline-flex h-8 items-center justify-center rounded-md px-4 text-sm font-medium focus:ring-2 focus:ring-primary focus:ring-offset-2 ${disabled ? 'bg-slate-100 text-slate-400' : 'bg-slate-100 text-slate-900 hover:bg-slate-200'}`}>
            Select {multiple ? 'Files' : 'File'}
          </span>
          <input
            id={id}
            type="file"
            className="sr-only"
            multiple={multiple}
            accept={accept?.join(',')}
            disabled={disabled}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {error && (
        <p className="mt-2 text-sm text-danger font-medium" role="alert">
          {error}
        </p>
      )}

      {selectedFiles.length > 0 && (
        <ul className="mt-4 space-y-2">
          {selectedFiles.map((sf, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between p-3 rounded-md border border-border-default bg-surface"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                {sf.previewUrl ? (
                  <img
                    src={sf.previewUrl}
                    alt="Preview"
                    className="h-10 w-10 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded bg-slate-100 text-slate-500">
                    {sf.file.type.includes('pdf') ? (
                      <FileIcon className="h-5 w-5" />
                    ) : (
                      <ImageIcon className="h-5 w-5" />
                    )}
                  </div>
                )}
                <div className="flex flex-col overflow-hidden">
                  <span className="truncate text-sm font-medium text-text-primary">
                    {sf.file.name}
                  </span>
                  <span className="text-xs text-text-muted">
                    {formatSize(sf.file.size)} &middot; {sf.file.type || 'Unknown type'}
                  </span>
                </div>
              </div>
              <IconButton
                icon={<X className="h-4 w-4" />}
                aria-label={`Remove ${sf.file.name}`}
                onClick={() => removeFile(idx)}
                variant="ghost"
                size="sm"
                disabled={disabled}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
