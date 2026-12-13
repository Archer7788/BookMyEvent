import { useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, MapPin, Sparkles } from 'lucide-react';
import type { EventSummary } from './api';
import { eventImage } from './event-art';
import { featuredEvents } from './event-discovery';
import { formatEventDate, formatPrice } from './format';

interface FeaturedProps {
  events: EventSummary[];
  now: number;
  onBook: (event: EventSummary) => void;
}

export function FeaturedEvents({ events, now, onBook }: FeaturedProps) {
  const [selected, setSelected] = useState('');
  const slides = featuredEvents(events, now);
  const index = Math.max(0, slides.findIndex(event => event.id === selected));
  const event = slides[index];
  if (!event) return null;

  function move(direction: number) {
    setSelected(slides[(index + direction + slides.length) % slides.length].id);
  }

  return (
    <section aria-label="Featured events" aria-roledescription="carousel" className="spotlight">
      <img key={event.id} src={eventImage(event)} alt="" fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover" />
      <div className="spotlight-shade absolute inset-0" />
      <div className="relative" aria-live="polite" aria-atomic="true">
        <p className="flex items-center gap-2 text-[0.7rem] font-bold tracking-[.17em] text-violet-100 uppercase">
          <Sparkles size={16} className="fill-violet-300 text-violet-300" aria-hidden="true" /> Featured event
        </p>
        <h2 className="spotlight-title line-clamp-3">{event.name}</h2>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-white/95">
          <time className="flex items-center gap-2" dateTime={event.startsAt}>
            <CalendarDays size={16} className="text-violet-200" />{formatEventDate(event.startsAt)}
          </time>
          <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
            <MapPin size={16} className="shrink-0 text-violet-200" />{event.venue}
          </span>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-7 sm:gap-4">
          <button type="button" className="button-primary gap-2 px-4 text-sm sm:gap-3 sm:px-5" onClick={() => onBook(event)}>
            Book tickets <ArrowUpRight size={18} aria-hidden="true" />
          </button>
          <span className="font-bold sm:text-lg">{formatPrice(event.ticketPrice)}
            {event.ticketPrice > 0 && <span className="ml-1 text-sm font-medium text-white/80 max-[380px]:sr-only">/ ticket</span>}
          </span>
        </div>
      </div>
      {slides.length > 1 && (
        <div className="spotlight-controls">
          <div className="mr-auto flex items-center gap-1.5 sm:mr-2" aria-hidden="true">
            {slides.map(slide => <span key={slide.id} className={'h-1.5 rounded-full transition-all ' +
              (event.id === slide.id ? 'w-6 bg-white' : 'w-1.5 bg-white/50')} />)}
          </div>
          <button type="button" aria-label="Previous featured event" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <button type="button" aria-label="Next featured event" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
      )}
    </section>
  );
}
