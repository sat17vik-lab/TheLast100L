import json, numpy as np
d = np.array(json.load(open('data.json')), dtype=np.float32)
np.random.seed(0); np.random.shuffle(d)
X, Y = d[:, :8], d[:, 8:10]
n = len(X); tr = int(n * .9)
Xt, Yt, Xv, Yv = X[:tr], Y[:tr], X[tr:], Y[tr:]
H = 32
W1 = np.random.randn(8, H).astype(np.float32) * .3; b1 = np.zeros(H, np.float32)
W2 = np.random.randn(H, H).astype(np.float32) * .2; b2 = np.zeros(H, np.float32)
W3 = np.random.randn(H, 2).astype(np.float32) * .2; b3 = np.zeros(2, np.float32)
P = [W1, b1, W2, b2, W3, b3]; M = [np.zeros_like(p) for p in P]; V = [np.zeros_like(p) for p in P]
sig = lambda z: 1 / (1 + np.exp(-z))
def fwd(x):
    h1 = np.maximum(0, x @ W1 + b1); h2 = np.maximum(0, h1 @ W2 + b2); return h1, h2, sig(h2 @ W3 + b3)
lr, t = 3e-3, 0
for ep in range(12):
    idx = np.random.permutation(tr)
    for i in range(0, tr, 512):
        j = idx[i:i+512]; x, y = Xt[j], Yt[j]
        h1, h2, o = fwd(x); g = (o - y) * o * (1 - o) * 2 / len(j)
        gW3 = h2.T @ g; gb3 = g.sum(0); gh2 = g @ W3.T * (h2 > 0)
        gW2 = h1.T @ gh2; gb2 = gh2.sum(0); gh1 = gh2 @ W2.T * (h1 > 0)
        gW1 = x.T @ gh1; gb1 = gh1.sum(0)
        t += 1
        for p, gr, m, v in zip(P, [gW1, gb1, gW2, gb2, gW3, gb3], M, V):
            m[:] = .9 * m + .1 * gr; v[:] = .999 * v + .001 * gr * gr
            p -= lr * (m / (1 - .9**t)) / (np.sqrt(v / (1 - .999**t)) + 1e-8)
    mae = np.abs(fwd(Xv)[2] - Yv).mean(0) * 100
    base = np.abs(Xv[:, 1:2] - Yv).mean(0) * 100
    print(ep, 'MAE pts', mae, 'naive', base)
json.dump({'layers': [[W1.tolist(), b1.tolist()], [W2.tolist(), b2.tolist()], [W3.tolist(), b3.tolist()]], 'inputs': ['supply_ratio', 'stability', 'trust', 'infrastructure', 'hours_left', 'phase', 'store_cover', 'efficiency'], 'outputs': ['stability_6h', 'stability_12h'], 'val_mae_points': mae.tolist(), 'naive_mae_points': base.tolist()}, open('forecast_weights.json', 'w'))
