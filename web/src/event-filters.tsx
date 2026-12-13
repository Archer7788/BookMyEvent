import type { FormEvent } from 'react';
import { Search } from 'lucide-react';
import { eventCategories } from '../../shared/event-categories.ts';
import { eventFilterNames } from './event-discovery';

interface EventFiltersProps {
  filters: URLSearchParams;
  onChange: (filters: URLSearchParams) => void;
}

export function EventFilters({ filters, onChange }: EventFiltersProps) {
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const name of eventFilterNames) {
      const value = String(fields.get(name) ?? '').trim();
      if (value) next.set(name, value);
    }
    onChange(next);
  }

  return (
    <form aria-label="Search and filter events" onSubmit={applyFilters} className="mb-7 rounded-[1.6rem] border border-line bg-white p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Event name
          <input name="name" type="search" className="field" placeholder="Search by name" defaultValue={filters.get('name') ?? ''} />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Venue
          <input name="venue" type="search" className="field" placeholder="Any venue" defaultValue={filters.get('venue') ?? ''} />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Category
          <input name="category" className="field" placeholder="Any category" list="event-categories" defaultValue={filters.get('category') ?? ''} />
          <datalist id="event-categories">
            {eventCategories.map(({ value, label }) => <option key={value} value={label} />)}
          </datalist>
        </label>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          From date
          <input name="from" type="date" className="field min-w-0" defaultValue={filters.get('from') ?? ''} />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          To date
          <input name="to" type="date" className="field min-w-0" defaultValue={filters.get('to') ?? ''} />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Min price (₹)
          <input name="minPrice" type="number" min="0" step="0.01" className="field min-w-0" defaultValue={filters.get('minPrice') ?? ''} />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Max price (₹)
          <input name="maxPrice" type="number" min="0" step="0.01" className="field min-w-0" defaultValue={filters.get('maxPrice') ?? ''} />
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <button type="reset" className="button-secondary" onClick={() => onChange(new URLSearchParams())}>Clear filters</button>
        <button type="submit" className="button-primary"><Search size={17} aria-hidden="true" /> Search events</button>
      </div>
    </form>
  );
}
