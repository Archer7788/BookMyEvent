const ticketPrice = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const eventDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export function formatPrice(amount: number): string {
  return amount === 0 ? 'Free' : ticketPrice.format(amount);
}

export function formatEventDate(timestamp: string): string {
  return eventDate.format(new Date(timestamp));
}
