import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, ChevronDown, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SelectOption } from '@/shared/types/common.types';
import { cn } from '@/shared/utils/cn';
import { Badge } from './badge';

export interface MultiSelectProps<TValue extends string | number = string> {
  options: Array<SelectOption<TValue>>;
  value: TValue[];
  onChange: (next: TValue[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
}

export function MultiSelect<TValue extends string | number = string>({
  options,
  value,
  onChange,
  placeholder = 'Select options...',
  searchPlaceholder = 'Filter options...',
  disabled = false,
  id,
  'aria-label': ariaLabel,
}: MultiSelectProps<TValue>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const selectedOptions = useMemo(
    () => options.filter((o) => value.includes(o.value)),
    [options, value],
  );

  const toggleValue = (val: TValue) => {
    if (value.includes(val)) {
      onChange(value.filter((v) => v !== val));
    } else {
      onChange([...value, val]);
    }
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={open}
          className={cn(
            'flex min-h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          )}
        >
          <div className="flex flex-wrap items-center gap-1">
            {selectedOptions.length === 0 ? (
              <span className="text-muted-foreground">{placeholder}</span>
            ) : (
              selectedOptions.map((opt) => (
                <Badge key={String(opt.value)} variant="secondary" className="gap-1">
                  {opt.label}
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${opt.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleValue(opt.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleValue(opt.value);
                      }
                    }}
                    className="rounded-full hover:bg-muted"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </span>
                </Badge>
              ))
            )}
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          className="z-50 mt-1 w-[var(--radix-popover-trigger-width)] rounded-md border bg-card p-2 text-card-foreground shadow-md"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="mb-2 h-8 w-full rounded-sm border border-input bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <ul role="listbox" aria-multiselectable="true" className="max-h-56 overflow-auto">
            {filtered.length === 0 ? (
              <li className="py-2 text-center text-xs text-muted-foreground">No matches</li>
            ) : (
              filtered.map((opt) => {
                const selected = value.includes(opt.value);
                return (
                  <li key={String(opt.value)}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={opt.disabled}
                      onClick={() => toggleValue(opt.value)}
                      className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                          selected && 'bg-primary text-primary-foreground',
                        )}
                      >
                        {selected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
