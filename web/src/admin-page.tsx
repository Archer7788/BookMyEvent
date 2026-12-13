import { useState } from 'react';
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminEventDialog, type AdminEventAction } from './admin-event-dialog';
import type { EventSummary } from './api';
import { eventImage } from './event-art';
import { formatEventDate, formatPrice } from './format';
import { useApiResource, type ProtectedPageProps } from './use-api-resource';

function EventManagementRow({ event, onAction }: { event: EventSummary; onAction: (action: AdminEventAction) => void }) {
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-4 p-4 transition-colors hover:bg-violet-50/40 sm:p-5 md:items-center lg:grid-cols-[auto_minmax(0,1fr)_auto]">
      <img src={eventImage(event)} alt="" loading="lazy" className="size-16 rounded-xl object-cover sm:h-24 sm:w-32" />
      <div className="min-w-0">
        <p className="text-xs font-bold text-brand wrap-break-word">{event.code}</p>
        <h2 className="mt-1 text-xl font-bold tracking-tight wrap-break-word">{event.name}</h2>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
          <span className="min-w-0 wrap-break-word">{event.venue}</span>
          <span className="min-w-0 wrap-break-word capitalize">{event.category}</span>
        </div>
        <p className="mt-2 text-sm font-semibold">{formatPrice(event.ticketPrice)} · {event.seatsAvailable} seats available</p>
      </div>
      <div className="col-span-full flex flex-wrap gap-2 lg:col-auto">
        <button type="button" className="button-secondary px-3 text-sm" aria-label={`Edit ${event.name}`} onClick={() => onAction({ kind: 'edit', event })}>
          <Pencil size={16} aria-hidden="true" /> Edit
        </button>
        <button type="button" className="button-secondary px-3 text-sm" aria-label={`Add seats to ${event.name}`} onClick={() => onAction({ kind: 'seats', event })}>
          <Plus size={16} aria-hidden="true" /> Add seats
        </button>
        <button type="button" className="button-secondary px-3 text-sm text-danger" aria-label={`Delete ${event.name}`} onClick={() => onAction({ kind: 'delete', event })}>
          <Trash2 size={16} aria-hidden="true" /> Delete
        </button>
      </div>
    </li>
  );
}

export function AdminPage({ token, onSessionExpired }: ProtectedPageProps) {
  const { state, reload } = useApiResource<{ events: EventSummary[] }>('/api/events/manage', { token, onSessionExpired });
  const [action, setAction] = useState<AdminEventAction | null>(null);
  const [notice, setNotice] = useState('');

  function openDialog(next: AdminEventAction) {
    setNotice('');
    setAction(next);
  }

  return (
    <main id="main-content" className="page-width py-8 sm:py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">Manage events</h1>
        <button type="button" className="button-primary" onClick={() => openDialog({ kind: 'create' })}>
          <Plus size={19} aria-hidden="true" /> Add event
        </button>
      </div>
      {notice && <p role="status" className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">{notice}</p>}
      {state.status === 'loading' && <p role="status" className="rounded-2xl border border-line bg-white p-8 text-muted">Loading events…</p>}
      {state.status === 'error' && (
        <div className="rounded-2xl border border-line bg-white p-8">
          <p role="alert" className="mb-4 font-semibold text-danger">{state.message}</p>
          <button type="button" className="button-secondary" onClick={reload}>Try again</button>
        </div>
      )}
      {state.status === 'ready' && (state.data.events.length ? (
        <ul className="surface divide-y divide-line">
          {state.data.events.map((event) => <EventManagementRow event={event} key={event.id} onAction={openDialog} />)}
        </ul>
      ) : (
        <div className="grid justify-items-center gap-3 rounded-[1.6rem] border border-line bg-white p-12 text-center">
          <CalendarDays size={33} className="text-brand" aria-hidden="true" />
          <p className="font-display text-2xl font-bold">No events to manage</p>
        </div>
      ))}
      {action && (
        <AdminEventDialog action={action} token={token} onSessionExpired={onSessionExpired} onDismiss={() => setAction(null)}
          onComplete={(message) => { setAction(null); setNotice(message); reload(); }} />
      )}
    </main>
  );
}
