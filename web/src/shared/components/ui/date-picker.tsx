import { Calendar } from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { Input } from './input';

export interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export function DatePicker({
  value = '',
  onChange,
  min,
  max,
  id,
  className,
  disabled = false,
  'aria-label': ariaLabel = 'Select date',
}: DatePickerProps) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Calendar
        className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9"
      />
    </div>
  );
}
