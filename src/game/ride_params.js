// URL parameters for trying the boardable train on a phone (GAME.md):
//   ?train=board            the next platform train comes soon and is in service
//   &ride=wrong|right       where it takes you
//   &to=<station or line>   e.g. to=pimlico, to=russell-square, to=central
//   &hold=obstruction|red|signal|front|ill|ready   what the driver says
let cached = null;

export function rideParams() {
  if (cached) return cached;
  const out = { board: false, ride: null, to: null, hold: null };
  try {
    const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
    out.board = q.get('train') === 'board';
    const r = q.get('ride');
    if (r === 'wrong' || r === 'right') out.ride = r;
    out.to = q.get('to') || null;
    out.hold = q.get('hold') || null;
  } catch { /* no URL: defaults */ }
  cached = out;
  return out;
}
