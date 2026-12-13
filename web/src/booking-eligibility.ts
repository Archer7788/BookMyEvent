import type { Booking } from './api';

export function canCancelBooking(booking: Pick<Booking, 'status'> & { event: { startsAt: string } }, now: number): boolean {
  return booking.status === 'confirmed' && Date.parse(booking.event.startsAt) > now;
}
