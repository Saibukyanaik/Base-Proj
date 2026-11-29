# Phase-correlation optical flow on the 30fps preview: page speed (vertical shift at frame centre)
# and zoom (left vs right bands moving apart or together).
import numpy as np, glob, sys
fr = sorted(glob.glob(sys.argv[1] + '/f*.raw'))
def load(f): return np.fromfile(f, np.uint8).reshape(576, 720).astype(np.float32)
def shift(a, b):
    w = np.hanning(a.shape[0])[:, None] * np.hanning(a.shape[1])[None, :]
    A, B = np.fft.fft2((a - a.mean()) * w), np.fft.fft2((b - b.mean()) * w)
    R = A * np.conj(B); R /= np.abs(R) + 1e-9
    r = np.fft.ifft2(R).real; i, j = np.unravel_index(np.argmax(r), r.shape)
    # sub-pixel by parabola
    def sub(m, k, n):
        y0, y1, y2 = m[(k - 1) % n], m[k], m[(k + 1) % n]; d = y0 - 2 * y1 + y2
        return k + (0.5 * (y0 - y2) / d if d else 0)
    di, dj = sub(r[:, j], i, r.shape[0]), sub(r[i, :], j, r.shape[1])
    if di > r.shape[0] / 2: di -= r.shape[0]
    if dj > r.shape[1] / 2: dj -= r.shape[1]
    return di, dj, r.max()
rows = []
prev = load(fr[0])
for k in range(1, len(fr)):
    cur = load(fr[k]); t = k / 30
    vy, _, cv = shift(prev[200:380, 100:620], cur[200:380, 100:620])
    _, lx, cl = shift(prev[200:380, 10:230], cur[200:380, 10:230])
    _, rx, cr = shift(prev[200:380, 490:710], cur[200:380, 490:710])
    # content moving up the frame = +speed; sides converging (left band moving right, right band left) = +zoom out
    rows.append((t, vy * 2 * 30, (rx - lx) * 2, cv, min(cl, cr)))
    prev = cur
rows = np.array(rows)
good = rows[:, 3] > 0.12
print('confident speed samples: %d / %d' % (good.sum(), len(rows)))
# a robust running median over 5 frames rejects single-frame lock failures on near-blank page areas
med = np.array([np.median(rows[max(0, i-2):i+3][good[max(0, i-2):i+3], 1]) if good[max(0, i-2):i+3].any() else np.nan for i in range(len(rows))])
rows[:, 1] = med
fl = rows[(rows[:, 0] >= 3.0) & (rows[:, 0] <= 7.3) & ~np.isnan(rows[:, 1])]
print('frames', len(rows))
print('glide 3.0-7.3  speed px/s: min %.0f  max %.0f  mean %.0f' % (fl[:, 1].min(), fl[:, 1].max(), fl[:, 1].mean()))
dips = [(round(a,2), round(b)) for a, b, *_ in fl if b < fl[:, 1].mean() * 0.9]
print('dips >10%% below mean: %d %s' % (len(dips), dips[:6]))
flight = rows[rows[:, 0] < 7.75]
zi = flight[flight[:, 2] < -0.6]
print('zoom-in frames in flight (sides moving apart > 0.6px): %d %s' % (len(zi), [round(x, 2) for x in zi[:8, 0]]))
for t in (0.3, 0.9, 1.4, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 7.6, 8.0):
    r = rows[np.argmin(abs(rows[:, 0] - t))]; print('  t=%.2f  speed %6.0f px/s  zoom %+.2f' % tuple(r[:3]))
np.savetxt(sys.argv[1] + '/../flow_measured.csv', rows, delimiter=',', header='t,screen_speed_px_s,zoom_out_px,conf_speed,conf_zoom', fmt='%.4f')
