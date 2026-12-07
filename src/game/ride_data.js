// The train you can board (see GAME.md, "The train you can board"): where it
// may take you, and what is said on the way. Pure data and pure functions,
// so the game and the voice-recording tools read the very same sentences.
//
// Other lines: each is listed end to end in its real station order (main
// through route only: the Central line's Ealing Broadway and Hainault
// branches, and the Piccadilly's Uxbridge branch and Terminal 4 loop, are
// left off). `dirs` names the direction of travel towards the first and
// towards the last station of the list. Sources in REFERENCES.md.
import { RNG, hash32 } from '../util/rng.js';
import { WALK } from './line.js';

export const OTHER_LINES = {
  bakerloo: {
    dirs: ['Northbound', 'Southbound'],
    stations: ['Harrow & Wealdstone', 'Kenton', 'South Kenton', 'North Wembley', 'Wembley Central', 'Stonebridge Park', 'Harlesden',
      'Willesden Junction', 'Kensal Green', "Queen's Park", 'Kilburn Park', 'Maida Vale', 'Warwick Avenue', 'Paddington', 'Edgware Road',
      'Marylebone', 'Baker Street', "Regent's Park", 'Oxford Circus', 'Piccadilly Circus', 'Charing Cross', 'Embankment', 'Waterloo',
      'Lambeth North', 'Elephant & Castle'],
    inter: {
      'Harrow & Wealdstone': ['rail'], 'Wembley Central': ['rail'], 'Willesden Junction': ['rail'], "Queen's Park": ['rail'],
      Paddington: ['circle', 'district', 'hammersmith', 'elizabeth', 'rail'], Marylebone: ['rail'],
      'Baker Street': ['circle', 'hammersmith', 'jubilee', 'metropolitan'], 'Oxford Circus': ['central', 'victoria'],
      'Piccadilly Circus': ['piccadilly'], 'Charing Cross': ['northern', 'rail'], Embankment: ['circle', 'district', 'northern'],
      Waterloo: ['jubilee', 'northern', 'waterloo', 'rail'], 'Elephant & Castle': ['northern', 'rail'],
    },
  },
  piccadilly: {
    dirs: ['Eastbound', 'Westbound'],
    stations: ['Cockfosters', 'Oakwood', 'Southgate', 'Arnos Grove', 'Bounds Green', 'Wood Green', 'Turnpike Lane', 'Manor House',
      'Finsbury Park', 'Arsenal', 'Holloway Road', 'Caledonian Road', "King's Cross St. Pancras", 'Russell Square', 'Holborn',
      'Covent Garden', 'Leicester Square', 'Piccadilly Circus', 'Green Park', 'Hyde Park Corner', 'Knightsbridge', 'South Kensington',
      'Gloucester Road', "Earl's Court", 'Barons Court', 'Hammersmith', 'Acton Town', 'South Ealing', 'Northfields', 'Boston Manor',
      'Osterley', 'Hounslow East', 'Hounslow Central', 'Hounslow West', 'Hatton Cross', 'Heathrow Terminals 2 & 3', 'Heathrow Terminal 5'],
    inter: {
      'Finsbury Park': ['victoria', 'rail'], "King's Cross St. Pancras": ['circle', 'hammersmith', 'metropolitan', 'northern', 'victoria', 'rail'],
      Holborn: ['central'], 'Leicester Square': ['northern'], 'Piccadilly Circus': ['bakerloo'], 'Green Park': ['jubilee', 'victoria'],
      'South Kensington': ['circle', 'district'], 'Gloucester Road': ['circle', 'district'], "Earl's Court": ['district'],
      'Barons Court': ['district'], Hammersmith: ['district', 'hammersmith'], 'Acton Town': ['district'],
      'Heathrow Terminals 2 & 3': ['elizabeth', 'rail'], 'Heathrow Terminal 5': ['elizabeth', 'rail'],
    },
  },
  central: {
    dirs: ['Westbound', 'Eastbound'],
    stations: ['West Ruislip', 'Ruislip Gardens', 'South Ruislip', 'Northolt', 'Greenford', 'Perivale', 'Hanger Lane', 'North Acton',
      'East Acton', 'White City', "Shepherd's Bush", 'Holland Park', 'Notting Hill Gate', 'Queensway', 'Lancaster Gate', 'Marble Arch',
      'Bond Street', 'Oxford Circus', 'Tottenham Court Road', 'Holborn', 'Chancery Lane', "St. Paul's", 'Bank', 'Liverpool Street',
      'Bethnal Green', 'Mile End', 'Stratford', 'Leyton', 'Leytonstone', 'Snaresbrook', 'South Woodford', 'Woodford', 'Buckhurst Hill',
      'Loughton', 'Debden', 'Theydon Bois', 'Epping'],
    inter: {
      'West Ruislip': ['rail'], 'South Ruislip': ['rail'], Greenford: ['rail'], "Shepherd's Bush": ['rail'],
      'Notting Hill Gate': ['circle', 'district'], 'Bond Street': ['jubilee', 'elizabeth'], 'Oxford Circus': ['bakerloo', 'victoria'],
      'Tottenham Court Road': ['northern', 'elizabeth'], Holborn: ['piccadilly'], Bank: ['northern', 'waterloo', 'dlr'],
      'Liverpool Street': ['circle', 'hammersmith', 'metropolitan', 'elizabeth', 'rail'], 'Mile End': ['district', 'hammersmith'],
      Stratford: ['jubilee', 'elizabeth', 'dlr', 'rail'],
    },
  },
  victoria: {
    dirs: ['Northbound', 'Southbound'],
    stations: ['Walthamstow Central', 'Blackhorse Road', 'Tottenham Hale', 'Seven Sisters', 'Finsbury Park', 'Highbury & Islington',
      "King's Cross St. Pancras", 'Euston', 'Warren Street', 'Oxford Circus', 'Green Park', 'Victoria', 'Pimlico', 'Vauxhall',
      'Stockwell', 'Brixton'],
    inter: {
      'Walthamstow Central': ['rail'], 'Blackhorse Road': ['rail'], 'Tottenham Hale': ['rail'], 'Seven Sisters': ['rail'],
      'Finsbury Park': ['piccadilly', 'rail'], 'Highbury & Islington': ['rail'],
      "King's Cross St. Pancras": ['circle', 'hammersmith', 'metropolitan', 'northern', 'piccadilly', 'rail'], Euston: ['northern', 'rail'],
      'Warren Street': ['northern'], 'Oxford Circus': ['bakerloo', 'central'], 'Green Park': ['jubilee', 'piccadilly'],
      Victoria: ['circle', 'district', 'rail'], Vauxhall: ['rail'], Stockwell: ['northern'], Brixton: ['rail'],
    },
  },
  jubilee: {
    dirs: ['Northbound', 'Southbound'],
    stations: ['Stanmore', 'Canons Park', 'Queensbury', 'Kingsbury', 'Wembley Park', 'Neasden', 'Dollis Hill', 'Willesden Green',
      'Kilburn', 'West Hampstead', 'Finchley Road', 'Swiss Cottage', "St. John's Wood", 'Baker Street', 'Bond Street', 'Green Park',
      'Westminster', 'Waterloo', 'Southwark', 'London Bridge', 'Bermondsey', 'Canada Water', 'Canary Wharf', 'North Greenwich',
      'Canning Town', 'West Ham', 'Stratford'],
    inter: {
      'Wembley Park': ['metropolitan'], 'Finchley Road': ['metropolitan'], 'West Hampstead': ['rail'],
      'Baker Street': ['bakerloo', 'circle', 'hammersmith', 'metropolitan'], 'Bond Street': ['central', 'elizabeth'],
      'Green Park': ['piccadilly', 'victoria'], Westminster: ['circle', 'district'], Waterloo: ['bakerloo', 'northern', 'waterloo', 'rail'],
      'London Bridge': ['northern', 'rail'], 'Canada Water': ['rail'], 'Canary Wharf': ['elizabeth', 'dlr'], 'Canning Town': ['dlr'],
      'West Ham': ['district', 'hammersmith', 'dlr', 'rail'], Stratford: ['central', 'elizabeth', 'dlr', 'rail'],
    },
  },
};

// Where the wrong train can leave you: deep-level tube platforms on other
// lines, none with platform-edge doors. Tile colours are approximations (two
// sourced, the rest guesses) of
// each station's platform tiling (REFERENCES.md says how close).
const T = (id, ground, band, skirt, grout, letter) => ({ id, ground, band, accent: band, skirt, grout, letter: letter || skirt });
export const RIDE_STATIONS = [
  { name: 'Lambeth North', line: 'bakerloo', theme: T('lambeth', '#ece5c8', '#7b3f1d', '#5e2f15', '#bcb598') },
  { name: "Regent's Park", line: 'bakerloo', theme: T('regents', '#eadfb4', '#6b3a1c', '#4e2a14', '#bbb08a') },
  { name: 'Russell Square', line: 'piccadilly', theme: T('russell', '#e9e6d2', '#1f6f66', '#16403c', '#b8b5a2', '#101614') },
  { name: 'Covent Garden', line: 'piccadilly', theme: T('covent', '#efe6c2', '#c79a2b', '#7a5a14', '#bfb694', '#5e2a1a') },
  { name: 'Holborn', line: 'central', theme: T('holborn', '#eceadf', '#4a5f8f', '#2f3f63', '#bbb9ae') },
  { name: 'Chancery Lane', line: 'central', theme: T('chancery', '#f0eee6', '#9a1f1a', '#3a3a3c', '#c2c0b8', '#2a2a2c') },
  { name: 'Lancaster Gate', line: 'central', theme: T('lancaster', '#efeee8', '#3c3e42', '#2c2e31', '#c0bfb9') },
  { name: 'Pimlico', line: 'victoria', theme: T('pimlico', '#e6e6e0', '#d9b61f', '#5c6166', '#b6b6b0', '#3a3d40') },
  { name: 'Swiss Cottage', line: 'jubilee', theme: T('swiss', '#eadfbd', '#b0611f', '#6e3a12', '#bcb190') },
];
export const rideStation = (name) => RIDE_STATIONS.find((s) => s.name === name) || null;

// What the driver says while the train stands in the tunnel (a man's voice,
// through the car's PA; recorded by tools/record_driver.py).
export const HOLDS = {
  obstruction: "Ladies and gentlemen, we're currently being held here due to an obstruction on the line. We should be moving shortly. I apologise for the delay.",
  red: "Ladies and gentlemen, we're being held at a red signal. We should be on the move again shortly. Thank you for your patience.",
  signal: "Ladies and gentlemen, we're being held here due to a signal failure. I'll keep you informed as soon as I have more information.",
  front: "Ladies and gentlemen, we're being held here because of a train in front of us. We should be moving shortly.",
  ill: "Ladies and gentlemen, we're being held here because of a person taken ill on a train in front. We'll be on the move as soon as possible. I apologise for the delay to your journey.",
  // only once the station has gone very wrong
  ready: "Ladies and gentlemen, we're being held here because the station ahead isn't ready for us yet. It won't be long now. Thank you for your patience.",
};
export const HOLD_IDS = ['obstruction', 'red', 'signal', 'front', 'ill'];
export const DRIVER_LINES = Object.values(HOLDS);

// Sonia's lines.
export const MIND_THE_GAP = 'Please mind the gap between the train and the platform.';
export const STAND_CLEAR = 'Stand clear of the doors, please.';
export const boardingCall = (platform, dest, via = '') => `The train now approaching platform ${platform} is for ${dest}${via ? ` ${via}` : ''}.`;
const lineWords = (l) => (l === 'rail' ? 'National Rail services' : l === 'dlr' ? 'the DLR' : l === 'elizabeth' ? 'the Elizabeth line'
  : l === 'hammersmith' ? 'the Hammersmith & City line' : l === 'waterloo' ? 'the Waterloo & City line' : `the ${l[0].toUpperCase()}${l.slice(1)} line`);
export function arrivalCall(name) {
  const s = rideStation(name), ls = s ? OTHER_LINES[s.line].inter[name] : null;
  const names = ls ? ls.map(lineWords) : [];
  const change = names.length ? ` Change here for ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]}.` : '';
  return `This is ${name}.${change} This train terminates here. All change, please.`;
}

const loose = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The ride number `n` (0 for the first) of the game with this seed.
// opts: { progress, wrong, last (the station the last wrong ride went to),
//         ride: 'wrong' | 'right', to: station or line, hold } — the last
// three are overrides (URL parameters, tests).
// → { outcome: 'wrong' | 'right', to: station name, line, hold: id }
export function pickRide(seed, n, opts = {}) {
  const rng = new RNG(hash32(seed >>> 0, 9000 + n * 29));
  const progress = opts.progress || 0, top = WALK.length - 1;
  let outcome = rng.chance(0.75) ? 'wrong' : 'right';
  let hold = HOLD_IDS[rng.int(0, HOLD_IDS.length - 1)];
  if ((opts.wrong || 0) >= 3 && rng.chance(0.3)) hold = 'ready';
  let pool = RIDE_STATIONS.filter((s) => s.name !== opts.last);
  let dest = pool[rng.int(0, pool.length - 1)];
  if (opts.ride === 'wrong' || opts.ride === 'right') outcome = opts.ride;
  if (opts.to) {
    const k = loose(opts.to), hit = RIDE_STATIONS.filter((s) => loose(s.name) === k || s.line === k);
    if (hit.length) { dest = hit[n % hit.length]; if (!opts.ride) outcome = 'wrong'; }
  }
  if (HOLDS[opts.hold]) hold = opts.hold;
  // the train never carries you past Hampstead: the way out is on foot
  if (progress >= top) outcome = 'wrong';
  if (outcome === 'right') return { outcome, to: WALK[Math.min(top, progress + 1)], line: 'northern', hold };
  return { outcome, to: dest.name, line: dest.line, hold };
}

// Everything a platform needs to dress itself as a station on another line
// (env.arrival, see world/platform_fit.js). dir: the platform's 'north' |
// 'south', used here only to pick one of the line's two directions.
// (Platform numbers: 1 for the first direction of `dirs`, 2 for the other —
// the game's convention, not checked against each real station.)
export function arrivalInfo(name, dir = 'north') {
  const s = rideStation(name);
  if (!s) return null;
  const L = OTHER_LINES[s.line], i = L.stations.indexOf(name), k = dir === 'north' ? 0 : 1;
  const ahead = k === 0 ? L.stations.slice(0, i + 1).reverse() : L.stations.slice(i);
  const lineName = `${s.line[0].toUpperCase()}${s.line.slice(1)} line`;
  return {
    name, line: s.line, lineName, theme: s.theme, stations: L.stations, inter: L.inter, ahead,
    label: `${L.dirs[k]} platform ${k + 1}`, terminus: ahead[ahead.length - 1],
    text: `${lineName}. ${L.dirs[k]} platform ${k + 1}. This station: ${name}.${ahead.length > 1 ? ` Then ${ahead.slice(1).join(', ')}.` : ''}`,
    stripText: `${lineName}. You are here: ${name}. ${L.stations.join(', ')}.`,
  };
}
