'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { pledgeClassOptions } from '@/lib/member-options';

export function PledgeClassPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const options = pledgeClassOptions.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function choose(name: string) {
    onChange(name);
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="pledge-class-picker">
      <button
        type="button"
        className="pledge-class-trigger"
        aria-expanded={open}
        aria-label={`Pledge class: ${value || 'No class'}. Choose pledge class`}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{value || 'No class'}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="pledge-class-panel">
          <input
            aria-label="Search pledge classes"
            placeholder="Search Alpha through Alpha Omega"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {value && (
            <button type="button" className="pledge-class-clear" onClick={() => choose('')}>
              Clear selection
            </button>
          )}
          <div className="pledge-class-grid" role="group" aria-label="Pledge class options">
            {options.map((name) => (
              <button
                type="button"
                key={name}
                className={value === name ? 'selected' : ''}
                aria-pressed={value === name}
                onClick={() => choose(name)}
              >
                {name}
              </button>
            ))}
            {!options.length && <p>No matching classes.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
