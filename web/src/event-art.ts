import type { EventSummary } from './api';

const demoPhotos = ['indie', 'derby', 'jazz', 'puppet', 'design', 'food', 'clay', 'comedy', 'run', 'books'];
const categoryPhotos = new Map([
  ['concert', 'indie'], ['sports', 'derby'], ['theatre', 'puppet'],
  ['conference', 'design'], ['festival', 'festival'],
]);

export function eventImage(event: Pick<EventSummary, 'code' | 'category'>): string {
  const demo = demoPhotos.find(photo => event.code === 'DEMO-' + photo.toUpperCase());
  const photo = demo ?? categoryPhotos.get(event.category.toLowerCase()) ?? 'other';
  return import.meta.env.BASE_URL + 'images/' + photo + '.webp';
}
