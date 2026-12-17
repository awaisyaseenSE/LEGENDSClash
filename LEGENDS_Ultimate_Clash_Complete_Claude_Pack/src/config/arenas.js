export const ARENAS = [
  { id: 'temple', name: 'Sunset Temple', short: 'Temple', accent: '#E9B85D' },
  { id: 'rooftop', name: 'Neon Rooftop', short: 'Rooftop', accent: '#47D6DF' },
];

export const DIFFICULTIES = [
  { id: 'easy', name: 'Easy' },
  { id: 'normal', name: 'Normal' },
  { id: 'hard', name: 'Hard' },
];

export function getArena(id) {
  return ARENAS.find((a) => a.id === id) || ARENAS[0];
}
