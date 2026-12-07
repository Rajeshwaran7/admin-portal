import { FileUp, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/shared/utils/cn';
import { formatBytes } from '@/shared/utils/format';

export interface FileUploadProps {
  accept?: string[];
  maxSizeBytes?: number;
  multiple?: boolean;
  progress?: number;
  onFilesSelected: (files: File[]) => void;
  onValidationError?: (message: string) => void;
}

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export function FileUpload({
  accept = ['text/csv', 'application/pdf', 'image/png', 'image/jpeg'],
  maxSizeBytes = DEFAULT_MAX_BYTES,
  multiple = false,
  progress,
  onFilesSelected,
  onValidationError,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const validateAndEmit = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const valid: File[] = [];

    for (const file of files) {
      if (accept.length > 0 && !accept.includes(file.type)) {
        onValidationError?.(`Unsupported file type: ${file.name}`);
        continue;
      }
      if (file.size > maxSizeBytes) {
        onValidationError?.(
          `${file.name} exceeds maximum allowed size (${formatBytes(maxSizeBytes)})`,
        );
        continue;
      }
      valid.push(file);
    }

    if (valid.length > 0) {
      setSelectedFiles(valid);
      onFilesSelected(valid);
    }
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload files"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          validateAndEmit(e.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isDragging ? 'border-primary bg-primary/5' : 'border-input hover:bg-muted/50',
        )}
      >
        <FileUp className="mb-2 h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm font-medium">Click or drag & drop files here</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Max {formatBytes(maxSizeBytes)} per file
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          accept={accept.join(',')}
          className="hidden"
          onChange={(e) => validateAndEmit(e.target.files)}
        />
      </div>

      {typeof progress === 'number' ? (
        <div className="space-y-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
          <p className="text-right text-xs text-muted-foreground">{progress}%</p>
        </div>
      ) : null}

      {selectedFiles.length > 0 ? (
        <ul className="space-y-1">
          {selectedFiles.map((file) => (
            <li
              key={`${file.name}-${file.size}`}
              className="flex items-center justify-between rounded-md border px-3 py-1.5 text-sm"
            >
              <span className="truncate">
                {file.name}{' '}
                <span className="text-xs text-muted-foreground">({formatBytes(file.size)})</span>
              </span>
              <button
                type="button"
                aria-label={`Clear ${file.name}`}
                onClick={() => setSelectedFiles((prev) => prev.filter((f) => f !== file))}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
