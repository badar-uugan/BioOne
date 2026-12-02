// Palm verification engine: runs the two models trained by bioone_ai.palm.run in plain JavaScript.
// Input: Uint8Array(96*96) grayscale. Used by the HTML demo and by Node for parity tests.
(function (root) {
  const N = 96;

  function hog(img) {
    // numpy.gradient: central differences inside, one-sided at the borders.
    const mag = new Float32Array(N * N), bins = new Uint8Array(N * N);
    const f = Math.fround, PI = f(Math.PI), K = f(9 / Math.PI); // float32 like numpy
    const px = (y, x) => f(img[y * N + x] / 255);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dy = f(y === 0 ? px(1, x) - px(0, x) : y === N - 1 ? px(N - 1, x) - px(N - 2, x) : f(px(y + 1, x) - px(y - 1, x)) / 2);
        const dx = f(x === 0 ? px(y, 1) - px(y, 0) : x === N - 1 ? px(y, N - 1) - px(y, N - 2) : f(px(y, x + 1) - px(y, x - 1)) / 2);
        mag[y * N + x] = f(Math.hypot(dx, dy));
        // numpy's float32 atan2(+0, negative) is 3.1415925, one ulp below float32 pi, so it lands in the last bin.
        let a = (dy === 0 && !Object.is(dy, -0) && dx < 0) ? f(3.1415925) : f(f(Math.atan2(dy, dx)) % PI);
        if (a < 0) a = f(a + PI);
        bins[y * N + x] = Math.min(Math.floor(f(a * K)), 8);
      }
    }
    const C = N / 8; // 12 cells per side
    const cells = new Float64Array(C * C * 9); // numpy bincount accumulates in float64
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      cells[((y >> 3) * C + (x >> 3)) * 9 + bins[y * N + x]] += mag[y * N + x];
    }
    // sliding 2x2 blocks; feature order inside a block is [bin][wy][wx] (numpy sliding_window_view).
    const B = C - 1, out = new Float32Array(B * B * 36);
    for (let by = 0; by < B; by++) for (let bx = 0; bx < B; bx++) {
      const o = (by * B + bx) * 36; let s = 0;
      for (let k = 0; k < 9; k++) for (let wy = 0; wy < 2; wy++) for (let wx = 0; wx < 2; wx++) {
        const v = Math.fround(cells[((by + wy) * C + (bx + wx)) * 9 + k]);
        out[o + k * 4 + wy * 2 + wx] = v; s += v * v;
      }
      const n = Math.max(Math.sqrt(s), 1e-6);
      for (let i = 0; i < 36; i++) out[o + i] /= n;
    }
    return out;
  }

  function conv(inp, ic, h, w, wt, bias, oc, k) {
    const pad = (k - 1) / 2, out = new Float32Array(oc * h * w);
    for (let o = 0; o < oc; o++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = bias[o];
      for (let c = 0; c < ic; c++) for (let ky = 0; ky < k; ky++) {
        const yy = y + ky - pad; if (yy < 0 || yy >= h) continue;
        for (let kx = 0; kx < k; kx++) {
          const xx = x + kx - pad; if (xx < 0 || xx >= w) continue;
          s += inp[(c * h + yy) * w + xx] * wt[((o * ic + c) * k + ky) * k + kx];
        }
      }
      out[(o * h + y) * w + x] = s > 0 ? s : 0; // ReLU
    }
    return out;
  }

  function pool(inp, c, h, w) {
    const H = h >> 1, W = w >> 1, out = new Float32Array(c * H * W);
    for (let ch = 0; ch < c; ch++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (ch * h + 2 * y) * w + 2 * x;
      out[(ch * H + y) * W + x] = Math.max(inp[i], inp[i + 1], inp[i + w], inp[i + w + 1]);
    }
    return out;
  }

  function embed(img, m) {
    const x0 = Float32Array.from(img, (v) => v / 255);
    let a = pool(conv(x0, 1, 96, 96, m.w0, m.b0, 16, 5), 16, 96, 96);   // 16x48x48
    a = pool(conv(a, 16, 48, 48, m.w3, m.b3, 32, 3), 32, 48, 48);        // 32x24x24
    a = conv(a, 32, 24, 24, m.w6, m.b6, 64, 3);                          // 64x24x24
    const g = new Float32Array(64 * 16); // adaptive average pool to 4x4 (6x6 windows)
    for (let c = 0; c < 64; c++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      let s = 0;
      for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) s += a[(c * 24 + y * 6 + j) * 24 + x * 6 + i];
      g[c * 16 + y * 4 + x] = s / 36;
    }
    const e = new Float32Array(64); let n = 0;
    for (let o = 0; o < 64; o++) {
      let s = m.b10[o];
      for (let i = 0; i < 1024; i++) s += g[i] * m.w10[o * 1024 + i];
      e[o] = s; n += s * s;
    }
    n = Math.max(Math.sqrt(n), 1e-12);
    for (let o = 0; o < 64; o++) e[o] /= n;
    return e;
  }

  // Features cached per image so identification over a gallery is cheap.
  function features(img, models) {
    return { hog: hog(img), emb: embed(img, models.cnn) };
  }

  function scoreHog(fa, fb, m) {
    let z = m.intercept;
    for (let i = 0; i < fa.length; i++) z += m.coef[i] * Math.abs(fa[i] - fb[i]);
    return 1 / (1 + Math.exp(-z));
  }

  function scoreCnn(ea, eb) { let s = 0; for (let i = 0; i < 64; i++) s += ea[i] * eb[i]; return s; }

  function compare(fa, fb, models) {
    return {
      hog: scoreHog(fa.hog, fb.hog, models.hog),
      cnn: scoreCnn(fa.emb, fb.emb),
    };
  }

  root.PalmEngine = { hog, embed, features, compare, scoreHog, scoreCnn };
  if (typeof module !== 'undefined') module.exports = root.PalmEngine;
})(typeof window !== 'undefined' ? window : globalThis);
