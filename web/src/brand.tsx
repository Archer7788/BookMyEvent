import { Link } from 'react-router';

export function Brand({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex w-fit items-center gap-2 rounded-md text-[1.35rem] font-extrabold tracking-[-.055em]">
      <img src={import.meta.env.BASE_URL + 'ticket.svg'} width="38" height="38" alt="" />
      <span>BookMy<span className="text-brand">Event</span></span>
    </Link>
  );
}
