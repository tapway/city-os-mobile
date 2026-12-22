import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { BlockTitle, List, ListItem, Sheet } from 'konsta/react';

export interface SelectGroup {
  label: string;
  options: { value: string; label: string }[];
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
        <div className="max-h-[70vh] overflow-y-auto pb-4">
          <BlockTitle>{label}</BlockTitle>
          {groups.map((g) => (
            <div key={g.label}>
              {groups.length > 1 && <div className="px-8 pb-1 pt-3 text-sm font-medium opacity-70">{g.label}</div>}
              <List strong inset className="!my-2">
                {g.options.map((o) => (
                  <ListItem
                    key={o.value}
                    link
                    chevron={false}
                    linkComponent="button"
                    linkProps={{ type: 'button', 'data-testid': `${id}-option`, 'data-value': o.value, 'aria-pressed': o.value === value }}
                    onClick={() => pick(o.value)}
                    title={<span className="whitespace-normal text-left">{o.label}</span>}
                    after={o.value === value ? <Check size={20} aria-hidden="true" className="text-primary" /> : null}
                  />
                ))}
              </List>
            </div>
          ))}
        </div>
      </Sheet>,
        document.querySelector('.k-app') ?? document.body,
      )}
    </>
  );
}
