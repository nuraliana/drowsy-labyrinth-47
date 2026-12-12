// Star Dune Observatory — theme, layout and level table for this variant.
export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 24, y: 92, w: 796, h: 604 };
export const PANEL = { x: 844, y: 24, w: 412, h: 672 };

export const THEME = {
  id: 'star-dune',
  title: 'STAR DUNE OBSERVATORY',
  subtitle: 'Chart the buried observatory. Reach the dawn gate before the wardens wake.',
  heroName: 'the Stargazer',
  exitName: 'DAWN GATE',
  gemName: 'star shards',
  keyName: 'brass keys',
  sentryName: 'dune wardens',
  trapName: 'quicksand pits',
  decor: 'dunes',
  signatureKind: 'break',
  signatureName: 'Dune Blast',
  signatureHelp: 'F  Dune Blast — blast through the wall you face (limited)',
  chalkName: 'Star crumbs',
  compassName: 'Astrolabe pulse',
  palette: {
    bgDeep: '#14102e', bgGlow: '#2b1d52', panel: '#1e1742', panelEdge: '#6b5320',
    floorA: '#3a2a5e', floorB: '#33255a', wall: '#e8b34b', wallDark: '#9a6b1e',
    wallTop: '#ffd97a', ink: '#f7ecd2', dim: '#c9b8e8', accent: '#ffd97a',
    exit: '#5ff2c8', exitCore: '#eafff6', hero: '#ff8a5c', heroCloak: '#2ec4b6',
    sentry: '#ff5470', gem: '#7df9ff', key: '#ffd700', trap: '#c98a3d',
    mapFloor: '#4a3678', mapWall: '#120c2a', mapSeen: '#8a6fd6', good: '#5ff2c8',
    danger: '#ff5470', chalk: '#f2d492',
  },
};

// Eight escalating charts: bigger grids, then keys, wardens, pits and scarcer tools.
export const LEVELS = [
  { name: 'First Chart', cols: 13, rows: 9, gems: 4, keys: 0, sentries: 0, traps: 0, chalk: 10, compass: 3, signature: 1, braid: 0.10 },
  { name: 'Brass Meridian', cols: 15, rows: 10, gems: 5, keys: 1, sentries: 1, traps: 2, chalk: 10, compass: 3, signature: 1, braid: 0.08 },
  { name: 'Warden\'s Walk', cols: 17, rows: 11, gems: 6, keys: 1, sentries: 2, traps: 3, chalk: 9, compass: 3, signature: 2, braid: 0.08 },
  { name: 'Quicksand Rows', cols: 19, rows: 12, gems: 7, keys: 2, sentries: 2, traps: 5, chalk: 9, compass: 2, signature: 2, braid: 0.06 },
  { name: 'The Astrolabe Deep', cols: 21, rows: 13, gems: 8, keys: 2, sentries: 3, traps: 6, chalk: 8, compass: 2, signature: 2, braid: 0.06 },
  { name: 'Eclipse Vault', cols: 23, rows: 14, gems: 9, keys: 2, sentries: 3, traps: 7, chalk: 8, compass: 2, signature: 3, braid: 0.05 },
  { name: 'Warden Court', cols: 25, rows: 15, gems: 10, keys: 3, sentries: 4, traps: 8, chalk: 7, compass: 2, signature: 3, braid: 0.05 },
  { name: 'Dawn Gate', cols: 27, rows: 16, gems: 12, keys: 3, sentries: 5, traps: 9, chalk: 7, compass: 2, signature: 3, braid: 0.04 },
];

export const HELP_LINES = [
  'Move: Arrow keys / WASD — or click a corridor to walk there',
  'Q  Drop a star crumb to mark a junction you have tried',
  'E  Astrolabe pulse — glows the next stretch of the true route',
  'F  Dune Blast — blast through the wall you face (limited)',
  'Gather brass keys to unseal the Dawn Gate. Shards raise your grade.',
  'Wardens cost a heart. Quicksand costs 5 seconds. P pause · R restart · M mute',
];
