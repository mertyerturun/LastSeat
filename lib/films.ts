export const films = [
  {
    id: 'afterlight',
    title: 'Afterlight',
    screen: '01',
    time: '20:30',
    rating: 'PG-13',
    genre: 'Sci-Fi',
    runtime: '1h 48m',
    art: '/horizon.webp',
    accent: '#d4b6ff',
    notes: [55, 43.65, 65.41, 49],
    description:
      'A lone android holds the last memory of sunlight in a world that has forgotten the dawn.',
    captions: [
      'The sun vanished 103 years ago.',
      'One machine kept a memory of daylight.',
      'Tonight, it wakes up.',
    ],
  },
  {
    id: 'nightshift',
    title: 'Nightshift',
    screen: '02',
    time: '22:45',
    rating: 'PG-13',
    genre: 'Thriller',
    runtime: '1h 56m',
    art: '/nightshift.webp',
    accent: '#68e7fa',
    notes: [41.2, 43.65, 36.71, 41.2],
    description:
      'A midnight courier has one last delivery. The address belongs to a street erased from every map.',
    captions: [
      'At midnight, the city erases a street.',
      'One driver remembers the way.',
      'The meter is still running.',
    ],
  },
  {
    id: 'sunward',
    title: 'Sunward',
    screen: '03',
    time: '17:15',
    rating: 'PG',
    genre: 'Adventure',
    runtime: '1h 34m',
    art: '/sunward.webp',
    accent: '#ffca82',
    notes: [87.31, 130.81, 98, 110],
    description:
      'A young cartographer sails beyond the last floating island to find the birthplace of the wind.',
    captions: [
      'At the edge of the map, the wind stopped.',
      'A little ship slipped its moorings.',
      'Above the clouds, a new world waits.',
    ],
  },
] as const;
export type Film = (typeof films)[number];
// The original screening key remains valid for all pre-catalogue tickets.
// A reserved suffix scopes the same evening to another screen, including in shared links.
export function filmFor(screening: string): Film {
  return (
    films.find(
      (f) => f.screen !== '01' && screening.length > 5 && screening.endsWith('-ls' + f.screen),
    ) ?? films[0]
  );
}
export function programme(screening: string) {
  const base = filmFor(screening) === films[0] ? screening : screening.slice(0, -5);
  const short = base.length <= 43 ? base : crypto.randomUUID().slice(0, 8);
  return films.map((f) => (f === films[0] ? base : short + '-ls' + f.screen));
}
