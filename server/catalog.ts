import type { Combo, HostelInfo, RestaurantInfo } from '../shared/types.js';

export const CAMPUS = 'KIET Group of Institutions, Ghaziabad';

export const HOSTELS: HostelInfo[] = [
  { id: 'bh1', name: 'Boys Hostel 1', kind: 'hostel', residents: 220, point: 'MessBunk Point · Gate 2' },
  { id: 'bh2', name: 'Boys Hostel 2', kind: 'hostel', residents: 260, point: 'MessBunk Point · Gate 2' },
  { id: 'gh1', name: 'Girls Hostel 1', kind: 'hostel', residents: 180, point: 'MessBunk Point · Gate 2' },
  { id: 'ab', name: 'Academic Block', kind: 'academic', residents: 600, point: 'Academic Block Gate' },
];

const c = (
  restaurantId: string,
  id: string,
  name: string,
  price: number,
  emoji: string,
  gradient: [string, string],
  veg: boolean,
  components: { name: string; qty: number }[],
): Combo => ({ id, restaurantId, name, price, emoji, gradient, veg, components });

// All restaurants and dishes are fictional.
export const RESTAURANTS: RestaurantInfo[] = [
  {
    id: 'r1',
    name: 'Tandoor Tales',
    emoji: '🍛',
    area: 'Main Road, 600 m',
    combos: [
      c('r1', 'r1-paneer-bowl', 'Paneer Rice Bowl + Coke', 119, '🍚', ['#FFB347', '#FC8019'], true, [
        { name: 'Paneer Rice Bowl', qty: 1 },
        { name: 'Coke 250 ml', qty: 1 },
      ]),
      c('r1', 'r1-chole-kulche', 'Chole Kulche Combo', 89, '🫓', ['#F9D423', '#FF8C42'], true, [
        { name: 'Chole (bowl)', qty: 1 },
        { name: 'Amritsari Kulcha', qty: 2 },
      ]),
      c('r1', 'r1-dal-rice', 'Dal Makhani Rice Combo', 99, '🍲', ['#D4885A', '#7B3F1D'], true, [
        { name: 'Dal Makhani (bowl)', qty: 1 },
        { name: 'Steamed Rice', qty: 1 },
        { name: 'Butter Roti', qty: 2 },
      ]),
    ],
  },
  {
    id: 'r2',
    name: 'Bowl Bandits',
    emoji: '🥡',
    area: 'Sector 9 Market, 1.1 km',
    combos: [
      c('r2', 'r2-fried-rice', 'Veg Fried Rice + Manchurian', 109, '🍜', ['#FFD166', '#EF8354'], true, [
        { name: 'Veg Fried Rice', qty: 1 },
        { name: 'Veg Manchurian (dry)', qty: 1 },
      ]),
      c('r2', 'r2-noodles', 'Hakka Noodles + Spring Roll', 99, '🍝', ['#FFE29F', '#FFA99F'], true, [
        { name: 'Hakka Noodles', qty: 1 },
        { name: 'Spring Roll', qty: 2 },
      ]),
      c('r2', 'r2-schezwan', 'Schezwan Rice Bowl + Coke', 119, '🌶️', ['#FF9A8B', '#D7263D'], true, [
        { name: 'Schezwan Rice Bowl', qty: 1 },
        { name: 'Coke 250 ml', qty: 1 },
      ]),
      c('r2', 'r2-chilli-paneer', 'Chilli Paneer Bowl', 129, '🥘', ['#C6F68D', '#F76B1C'], true, [
        { name: 'Chilli Paneer Bowl', qty: 1 },
        { name: 'Fried Rice (half)', qty: 1 },
      ]),
    ],
  },
  {
    id: 'r3',
    name: 'Wrap Wala Express',
    emoji: '🌯',
    area: 'Gate 2 Lane, 300 m',
    combos: [
      c('r3', 'r3-egg-roll', 'Egg Roll ×2 + Fries', 99, '🌯', ['#FFD89B', '#F6A04D'], false, [
        { name: 'Egg Roll', qty: 2 },
        { name: 'Fries (regular)', qty: 1 },
      ]),
      c('r3', 'r3-paneer-roll', 'Paneer Tikka Roll + Coke', 109, '🥙', ['#FFC371', '#FF5F6D'], true, [
        { name: 'Paneer Tikka Roll', qty: 1 },
        { name: 'Coke 250 ml', qty: 1 },
      ]),
      c('r3', 'r3-chicken-roll', 'Chicken Kathi Roll ×2', 129, '🍗', ['#F7971E', '#B24A1B'], false, [
        { name: 'Chicken Kathi Roll', qty: 2 },
      ]),
      c('r3', 'r3-tikki-burger', 'Aloo Tikki Burger + Fries', 79, '🍔', ['#FDC830', '#F37335'], true, [
        { name: 'Aloo Tikki Burger', qty: 1 },
        { name: 'Fries (regular)', qty: 1 },
      ]),
    ],
  },
  {
    id: 'r4',
    name: 'Thali Ghar Mini',
    emoji: '🍽️',
    area: 'Sector 7, 900 m',
    combos: [
      c('r4', 'r4-thali', 'Veg Thali Mini', 99, '🍱', ['#FFD27F', '#E8590C'], true, [
        { name: 'Mini Thali (dal, sabzi, rice, 2 roti)', qty: 1 },
      ]),
      c('r4', 'r4-rajma', 'Rajma Chawal Combo', 79, '🍛', ['#E9967A', '#8B2E1F'], true, [
        { name: 'Rajma (bowl)', qty: 1 },
        { name: 'Steamed Rice', qty: 1 },
      ]),
      c('r4', 'r4-kadhi', 'Kadhi Chawal + Gulab Jamun', 89, '🍮', ['#FFF176', '#FF9800'], true, [
        { name: 'Kadhi Pakoda (bowl)', qty: 1 },
        { name: 'Steamed Rice', qty: 1 },
        { name: 'Gulab Jamun', qty: 2 },
      ]),
      c('r4', 'r4-bhature', 'Chole Bhature', 109, '🥯', ['#F4D03F', '#CA6F1E'], true, [
        { name: 'Chole (bowl)', qty: 1 },
        { name: 'Bhature', qty: 2 },
      ]),
    ],
  },
];

export const ALL_COMBOS: Combo[] = RESTAURANTS.flatMap((r) => r.combos);
export const comboById = (id: string): Combo | undefined => ALL_COMBOS.find((x) => x.id === id);
export const restaurantById = (id: string): RestaurantInfo | undefined => RESTAURANTS.find((r) => r.id === id);
export const hostelById = (id: string): HostelInfo | undefined => HOSTELS.find((h) => h.id === id);
