import { Ticket } from 'lucide-react';
import { Link } from 'react-router';

export function Brand({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex w-fit items-center gap-2.5 rounded-md font-display text-xl font-bold tracking-tight">
      <span className="grid size-10 shrink-0 place-items-center rounded-[0.8rem] bg-brand text-white">
        <Ticket size={23} aria-hidden="true" className="-rotate-12" />
      </span>
      <span>BookMy<span className="text-brand">Event</span></span>
    </Link>
  );
}
