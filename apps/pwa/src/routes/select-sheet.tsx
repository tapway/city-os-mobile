import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { ListItem, Sheet } from 'konsta/react';

export interface SelectGroup {
  label: string;
  options: { value: string; label: string }[];
}

/** Options sorted A to Z by their shown label, in the app's language. */
export function alphabetical<T extends { label: string }>(options: T[], lang: string): T[] {
  return [...options].sort((a, b) => a.label.localeCompare(b.label, lang, { sensitivity: 'base' }));
}

/** The choices inside the sheet: plain left-aligned rows under small group headings. */
export function SelectOptions({
  id,
  groups,
  value,
  onPick,
}: {
  id: string;
  groups: SelectGroup[];
  value: string;
  onPick: (value: string) => void;
}) {
  return (
    <>
      {groups.map((g) => (
        <section key={g.label} className="pb-2">
          {groups.length > 1 && (
            <h3 className="px-6 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide opacity-70">
              {g.label}
            </h3>
          )}
          {g.options.map((o) => {
            const picked = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                data-testid={`${id}-option`}
                data-value={o.value}
                aria-pressed={picked}
                onClick={() => onPick(o.value)}
                className={`select-option flex min-h-12 w-full items-center justify-between gap-3 px-6 py-3 text-left text-base${picked ? ' is-picked font-medium' : ''}`}
              >
                <span>{o.label}</span>
                {picked && <Check size={20} aria-hidden="true" className="shrink-0 text-primary" />}
              </button>
            );
          })}
        </section>
      ))}
    </>
  );
}

/**
 * A dropdown in the app's own style: a list row that opens a bottom sheet of
 * choices, instead of the phone's native picker.
 */
export function SelectSheet({
  id,
  label,
  placeholder,
  value,
  groups,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  groups: SelectGroup[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const chosen = groups.flatMap((g) => g.options).find((o) => o.value === value);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <>
      <ListItem
        link
        linkComponent="button"
        linkProps={{ type: 'button', id, 'aria-haspopup': 'dialog', 'aria-expanded': open, 'data-testid': id }}
        onClick={() => setOpen(true)}
        innerClassName="!min-h-14"
        title={
          <span className="flex flex-col items-start text-left">
            <span className="text-xs opacity-70">{label}</span>
            <span className={chosen ? '' : 'opacity-50'}>{chosen?.label ?? placeholder}</span>
          </span>
        }
      />
      {/* Portalled to the app root so the sheet sits above the dock, not inside the scrolling page. */}
      {createPortal(
        <Sheet opened={open} onBackdropClick={() => setOpen(false)} className="pb-safe" role="dialog" aria-label={label}>
          <div className="mx-auto mt-3 h-1 w-8 rounded-full bg-current opacity-30" aria-hidden="true" />
          <h2 className="px-6 pb-2 pt-3 text-lg font-medium">{label}</h2>
          <div className="max-h-[65vh] overflow-y-auto pb-4">
            <SelectOptions id={id} groups={groups} value={value} onPick={pick} />
          </div>
        </Sheet>,
        document.querySelector('.k-app') ?? document.body,
      )}
    </>
  );
}
