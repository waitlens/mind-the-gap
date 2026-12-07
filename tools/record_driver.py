# Records the train driver's lines (tools/driver_lines.txt, made with
# `node tools/voice_lines.mjs --driver`) with Microsoft's en-GB Ryan neural
# voice (edge-tts), then runs each through ffmpeg so it sounds like a tube
# car's PA: telephone band (300-3400 Hz), squashed, a little overdriven.
# Clips go to public/voice/<key>.mp3 beside the station announcer's, with the
# same key (FNV-1a of the line, as in src/audio/voice.js), and are merged
# into public/voice/index.json. Only missing clips are recorded.
import asyncio, json, os, subprocess, sys, tempfile
import edge_tts

VOICE, RATE = 'en-GB-RyanNeural', '-8%'
FILTER = ('highpass=f=300,highpass=f=300,lowpass=f=3400,lowpass=f=3400,'
          'acompressor=threshold=-22dB:ratio=6:attack=4:release=120:makeup=6,'
          'asoftclip=type=tanh:threshold=0.6,volume=1.6,alimiter=limit=0.9')

def key(t):
    h = 0x811c9dc5
    for ch in t:
        h ^= ord(ch); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')

async def one(t, path, sem):
    async with sem:
        raw = tempfile.mktemp(suffix='.mp3')
        for _ in range(4):
            try:
                await edge_tts.Communicate(t, VOICE, rate=RATE).save(raw); break
            except Exception:
                await asyncio.sleep(2)
        else:
            print('FAILED', t, file=sys.stderr); return
        r = subprocess.run(['/usr/bin/ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-af', FILTER, '-ac', '1', '-ar', '24000', '-b:a', '48k', path], timeout=120)
        os.remove(raw)
        if r.returncode != 0: print('FFMPEG FAILED', t, file=sys.stderr)

async def main():
    lines = [l.strip() for l in open('tools/driver_lines.txt') if l.strip()]
    os.makedirs('public/voice', exist_ok=True)
    sem = asyncio.Semaphore(4)
    jobs, keys = [], []
    for t in lines:
        k = key(t); keys.append(k)
        p = f'public/voice/{k}.mp3'
        if not os.path.exists(p): jobs.append(one(t, p, sem))
    await asyncio.gather(*jobs)
    ipath = 'public/voice/index.json'
    idx = set(json.load(open(ipath))) if os.path.exists(ipath) else set()
    idx |= {k for k in keys if os.path.exists(f'public/voice/{k}.mp3')}
    json.dump(sorted(idx), open(ipath, 'w'))
    print(len([k for k in keys if k in idx]), 'driver clips;', len(idx), 'clips in all')
asyncio.run(main())
