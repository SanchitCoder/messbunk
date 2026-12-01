export { fmtMinute, fmtDuration } from '@shared/constants';
import type { HostelId, SlotStatus } from '@shared/types';

export const inr = (n: number): string => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const STATUS_LABEL: Record<SlotStatus, string> = {
  upcoming: 'Opens soon',
  open: 'Open for orders',
  preparing: 'Restaurants preparing',
  ready: 'Ready for pickup',
  picked_up: 'Rider on the way',
  arrived: 'Arrived at gate',
  completed: 'Completed',
  failed: 'Not enough orders',
  empty: 'No orders',
};

export const STATUS_TONE: Record<SlotStatus, 'neutral' | 'brand' | 'green' | 'red' | 'blue'> = {
  upcoming: 'neutral',
  open: 'brand',
  preparing: 'blue',
  ready: 'green',
  picked_up: 'blue',
  arrived: 'green',
  completed: 'green',
  failed: 'red',
  empty: 'neutral',
};

export const HOSTEL_SHORT: Record<HostelId, string> = { bh1: 'BH1', bh2: 'BH2', gh1: 'GH1', ab: 'Academic Block' };
