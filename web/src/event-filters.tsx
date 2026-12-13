import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Drama, LayoutGrid, Music2, PartyPopper, Presentation, Search, Shapes, SlidersHorizontal, Trophy, Users } from 'lucide-react';
import { ActionDialog } from './action-dialog';
import { maxTicketsPerAccountPerEvent } from '../../shared/booking-limits.ts';
import { eventCategories } from '../../shared/event-categories.ts';
import { eventFilterNames } from './event-discovery';

const icons = { concert: Music2, conference: Presentation, sports: Trophy, theatre: Drama, festival: PartyPopper, other: Shapes };
function filterDescription(key: typeof eventFilterNames[number], value: string) {
  switch (key) {
    case 'name': return '“' + value + '”';
    case 'venue': return 'At ' + value;
    case 'category': return value;
    case 'from': return 'From ' + value;
    case 'to': return 'Until ' + value;
    case 'minPrice': return 'Min ₹' + value + ' per ticket';
    case 'maxPrice': return 'Max ₹' + value + ' per ticket';
    case 'groupSize': return value + (value === '1' ? ' ticket' : ' tickets');
    case 'maxTotal': return 'Group budget ₹' + value;
  }
}

interface EventFiltersProps {
  filters: URLSearchParams;
  onChange: (filters: URLSearchParams) => void;
}

export function EventFilters({ filters, onChange }: EventFiltersProps) {
  const [panel, setPanel] = useState<'filters' | 'budget' | null>(null);
  const groupSize = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(filters.get('name') ?? '');
  const category = filters.get('category')?.toLowerCase() ?? '';
  const hasCategoryButton = eventCategories.some(option => option.value === category);
  const active = eventFilterNames.filter(key => filters.get(key)?.trim() && !(key === 'category' && hasCategoryButton));
  const advanced = active.filter(key => key !== 'name' && key !== 'category');

  // Native dialogs set their own initial focus when showModal runs.
  useEffect(() => {
    if (panel === 'budget') groupSize.current?.focus();
  }, [panel]);

  function clear() {
    setName('');
    setPanel(null);
    onChange(new URLSearchParams());
  }

  function search(value = category) {
    const next = new URLSearchParams(filters);
    if (name.trim()) next.set('name', name.trim());
    else next.delete('name');
    if (value) next.set('category', value);
    else next.delete('category');
    onChange(next);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const name of eventFilterNames) {
      const value = String(fields.get(name) ?? '').trim();
      if (value) next.set(name, value);
    }
    setPanel(null);
    onChange(next);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Upcoming events</h1>
        <form role="search" className="flex w-full gap-2 sm:w-auto sm:gap-3" onSubmit={e => { e.preventDefault(); search(); }}>
          <div className="relative min-w-0 flex-1 sm:w-56 lg:w-72">
            <button type="submit" aria-label="Search events" className="absolute inset-y-0 left-0 grid w-11 place-items-center rounded-xl text-muted hover:text-brand">
              <Search size={18} />
            </button>
            <input type="search" aria-label="Event name" className="field h-11 pl-11 text-sm" placeholder="Search events…"
              value={name} onChange={e => setName(e.target.value)} />
          </div>
          <button type="button" className="button-secondary hidden text-sm lg:inline-flex"
            onClick={() => setPanel('budget')} aria-haspopup="dialog">
            <Users size={17} /> Group budget
          </button>
          <button type="button" className="button-secondary text-sm" onClick={() => setPanel('filters')} aria-haspopup="dialog">
            <SlidersHorizontal size={16} /> Filters {advanced.length > 0 && <span className="text-brand">{advanced.length}</span>}
          </button>
        </form>
      </div>
      <div className="category-row" role="group" aria-label="Event categories">
        <button type="button" aria-pressed={!category} onClick={() => search('')}><LayoutGrid size={16} />All events</button>
        {eventCategories.map(({ value, label }) => {
          const Icon = icons[value];
          return (
            <button key={value} type="button" aria-pressed={category === value} onClick={() => search(value)}>
              <Icon size={16} />{label}
            </button>
          );
        })}
      </div>
      {active.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
          {active.map(key => (
            <span key={key} className="rounded-lg bg-mist px-3 py-1.5 font-medium wrap-anywhere text-brand-dark">
              {filterDescription(key, filters.get(key) ?? '')}
            </span>
          ))}
          <button type="button" onClick={clear} className="rounded-lg px-2 py-1.5 font-bold text-brand hover:underline">Clear filters</button>
        </div>
      )}
      {panel && (
        <ActionDialog title="Filter events" busy={false} onDismiss={() => setPanel(null)}>
          <form aria-label="Search and filter events" onSubmit={applyFilters}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-2 text-sm font-semibold sm:col-span-2">
                Event name
                <input name="name" type="search" className="field" placeholder="Search by name" defaultValue={name} />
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
            <div className="mt-3 grid gap-3 min-[420px]:grid-cols-2">
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                From date
                <input name="from" type="date" className="field min-w-0" defaultValue={filters.get('from') ?? ''} />
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                To date
                <input name="to" type="date" className="field min-w-0" defaultValue={filters.get('to') ?? ''} />
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                Min price per ticket
                <input name="minPrice" type="number" min="0" step="0.01" className="field min-w-0" defaultValue={filters.get('minPrice') ?? ''} />
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                Max price per ticket
                <input name="maxPrice" type="number" min="0" step="0.01" className="field min-w-0" defaultValue={filters.get('maxPrice') ?? ''} />
              </label>
            </div>
            <h3 className="mt-4 flex items-center gap-2 border-t border-line pt-3 font-bold"><Users size={18} className="text-brand" /> Group budget</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                Tickets for your group
                <input ref={groupSize} name="groupSize" type="number" min="1" max={maxTicketsPerAccountPerEvent} step="1" className="field"
                  placeholder="1" defaultValue={filters.get('groupSize') ?? ''} />
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-semibold">
                Total group budget (₹)
                <input name="maxTotal" type="number" min="0" step="0.01" className="field" placeholder="Any total"
                  defaultValue={filters.get('maxTotal') ?? ''} />
              </label>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button type="button" className="button-secondary" onClick={clear}>Clear filters</button>
              <button type="submit" className="button-primary"><Search size={17} aria-hidden="true" /> Search events</button>
            </div>
          </form>
        </ActionDialog>
      )}
    </>
  );
}
