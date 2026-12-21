import { once as j1 } from "node:events";
import { readFile as A1 } from "node:fs/promises";
import { resolve as m1 } from "node:path";
import { setImmediate as H1 } from "node:timers/promises";
import { parseArgs as $1 } from "node:util";
import { isMainThread as Q1, Worker as z1, parentPort as O1 } from "node:worker_threads";
import { openBoardWriter as t0 } from "./board-writer.mjs";
import { roundMap as Q } from "./round-map.mjs";
class e0 {
  constructor(h, s) {
    this.type = 2;
    const o = Math.floor(h.x / s) * s, y = Math.floor(h.y / s) * s, c = { x: o, y };
    this.fromChunk = {
      bottomLeft: c,
      sideLength: s
    }, this.chunkSideLength = s;
  }
  nextChunk(h) {
    const s = this.fromChunk.bottomLeft.x, o = this.fromChunk.bottomLeft.y, y = h.bottomLeft.x, c = h.bottomLeft.y, N = { x: y, y: c };
    return y === s && c === o ? N.y = o + this.chunkSideLength : c - y > o - s && c + y >= s + o ? c + y === s + o ? N.y = c + this.chunkSideLength : N.x = y + this.chunkSideLength : y + c > s + o && c - y <= o - s ? N.y = c - this.chunkSideLength : y + c <= s + o && c - y < o - s ? N.x = y - this.chunkSideLength : N.y = c + this.chunkSideLength, {
      bottomLeft: N,
      sideLength: this.chunkSideLength
    };
  }
}
class r0 {
  constructor(h, s) {
    this.type = 6;
    const o = Math.floor(h.x / s) * s, y = Math.floor(h.y / s) * s, c = { x: o, y };
    this.fromChunk = {
      bottomLeft: c,
      sideLength: s
    }, this.chunkSideLength = s;
  }
  nextChunk(h) {
    const s = this.fromChunk.bottomLeft.x, o = this.fromChunk.bottomLeft.y, y = h.bottomLeft.x, c = h.bottomLeft.y, N = { x: y, y: c };
    return y === s && c === o ? N.y = o + this.chunkSideLength * 2 : c - y > o - s && c + y >= s + o ? c + y === s + o ? N.y = c + this.chunkSideLength * 2 : N.x = y + this.chunkSideLength * 2 : y + c > s + o && c - y <= o - s ? N.y = c - this.chunkSideLength * 2 : y + c <= s + o && c - y < o - s ? N.x = y - this.chunkSideLength * 2 : N.y = c + this.chunkSideLength * 2, {
      bottomLeft: N,
      sideLength: this.chunkSideLength
    };
  }
}
class n0 {
  constructor(h, s) {
    this.type = 7, this.maxWidth = 1600;
    const o = Math.floor(h.x / s) * s, y = Math.floor(h.y / s) * s, c = { x: o, y };
    this.fromChunk = {
      bottomLeft: c,
      sideLength: s
    }, o < 0 ? this.tipX = o + s : this.tipX = o - s, y < 0 ? this.tipY = y + s : this.tipY = y - s, this.chunkSideLength = s;
  }
  nextChunk(h) {
    const s = this.fromChunk.bottomLeft.x, o = this.fromChunk.bottomLeft.y, y = h.bottomLeft.x, c = h.bottomLeft.y, N = Math.abs(s), _ = Math.abs(o), S = Math.abs(this.tipX), M = Math.abs(this.tipY), l = Math.abs(y), d = Math.abs(c), v = y <= 0 ? Math.max(s, this.tipX - this.maxWidth) : Math.min(s, this.tipX + this.maxWidth), k = {
      x: y,
      y: c
    };
    return y === s && c === o ? (k.x = this.tipX, k.y = this.tipY) : y === this.tipX && c === this.tipY ? y < 0 ? k.x = y - this.chunkSideLength : y > 0 ? k.x = y + this.chunkSideLength : s < 0 ? k.x = y - this.chunkSideLength : k.x = y + this.chunkSideLength : l < N && c === this.tipY && l - S < this.maxWidth ? y < 0 ? k.x = y - this.chunkSideLength : y > 0 ? k.x = y + this.chunkSideLength : s < 0 ? k.x = y - this.chunkSideLength : k.x = y + this.chunkSideLength : y === v && c === this.tipY ? (k.x = this.tipX, c < 0 ? k.y = c - this.chunkSideLength : c > 0 ? k.y = c + this.chunkSideLength : o < 0 ? k.y = c - this.chunkSideLength : k.y = c + this.chunkSideLength) : y === this.tipX && d < _ && d - M < this.maxWidth ? c < 0 ? k.y = c - this.chunkSideLength : c > 0 ? k.y = c + this.chunkSideLength : o < 0 ? k.y = c - this.chunkSideLength : k.y = c + this.chunkSideLength : (this.tipX < 0 ? this.tipX += this.chunkSideLength : this.tipX > 0 ? this.tipX -= this.chunkSideLength : this.tipX = 0, this.tipY < 0 ? this.tipY += this.chunkSideLength : this.tipY > 0 ? this.tipY -= this.chunkSideLength : this.tipY = 0, k.x = this.tipX, k.y = this.tipY), {
      bottomLeft: k,
      sideLength: this.chunkSideLength
    };
  }
}
class i0 {
  constructor(h, s) {
    this.type = 8;
    const o = Math.floor(h.x / s) * s, y = Math.floor(h.y / s) * s, c = { x: o, y };
    this.fromChunk = {
      bottomLeft: c,
      sideLength: s
    }, this.chunkSideLength = s, this.rowRadius = 5, this.yDominant = Math.abs(y) > Math.abs(o), this.slopeToCenter = o === 0 ? 1 : y / o;
  }
  toChunk(h) {
    return Math.floor(h / this.chunkSideLength) * this.chunkSideLength;
  }
  nextChunk(h) {
    const s = this.fromChunk.bottomLeft.x, o = this.fromChunk.bottomLeft.y, y = h.bottomLeft.x, c = h.bottomLeft.y;
    if (this.yDominant) {
      const _ = Math.floor(
        s + (c - o) / this.slopeToCenter
      );
      if (y < _ + this.chunkSideLength * (this.rowRadius - 1))
        return {
          bottomLeft: { x: y + this.chunkSideLength, y: c },
          sideLength: this.chunkSideLength
        };
      {
        const S = Math.floor(
          _ + this.chunkSideLength / this.slopeToCenter
        );
        return {
          bottomLeft: {
            x: this.toChunk(
              S - (this.rowRadius - 1) * this.chunkSideLength
            ),
            y: c < 0 ? c + this.chunkSideLength : c - this.chunkSideLength
          },
          sideLength: this.chunkSideLength
        };
      }
    }
    const N = Math.floor(
      o + (y - s) * this.slopeToCenter
    );
    if (c < N + this.chunkSideLength * (this.rowRadius - 1))
      return {
        bottomLeft: { x: y, y: c + this.chunkSideLength },
        sideLength: this.chunkSideLength
      };
    {
      const _ = Math.floor(
        N + this.chunkSideLength * this.slopeToCenter
      );
      return {
        bottomLeft: {
          x: y < 0 ? y + this.chunkSideLength : y - this.chunkSideLength,
          y: this.toChunk(
            _ - (this.rowRadius - 1) * this.chunkSideLength
          )
        },
        sideLength: this.chunkSideLength
      };
    }
  }
}
function o0(m) {
  return m && m.__esModule && Object.prototype.hasOwnProperty.call(m, "default") ? m.default : m;
}
var v1 = { exports: {} }, P1;
function s0() {
  return P1 || (P1 = 1, function(m) {
    var h = function(s) {
      var o = 1e7, y = 7, c = 9007199254740992, N = H(c), _ = "0123456789abcdefghijklmnopqrstuvwxyz", S = typeof BigInt == "function";
      function M(t, e, r, n) {
        return typeof t > "u" ? M[0] : typeof e < "u" ? +e == 10 && !r ? B(t) : W1(t, e, r, n) : B(t);
      }
      function l(t, e) {
        this.value = t, this.sign = e, this.isSmall = !1;
      }
      l.prototype = Object.create(M.prototype);
      function d(t) {
        this.value = t, this.sign = t < 0, this.isSmall = !0;
      }
      d.prototype = Object.create(M.prototype);
      function v(t) {
        this.value = t;
      }
      v.prototype = Object.create(M.prototype);
      function k(t) {
        return -9007199254740992 < t && t < c;
      }
      function H(t) {
        return t < 1e7 ? [t] : t < 1e14 ? [t % 1e7, Math.floor(t / 1e7)] : [t % 1e7, Math.floor(t / 1e7) % 1e7, Math.floor(t / 1e14)];
      }
      function $(t) {
        U(t);
        var e = t.length;
        if (e < 4 && J(t, N) < 0)
          switch (e) {
            case 0:
              return 0;
            case 1:
              return t[0];
            case 2:
              return t[0] + t[1] * o;
            default:
              return t[0] + (t[1] + t[2] * o) * o;
          }
        return t;
      }
      function U(t) {
        for (var e = t.length; t[--e] === 0; ) ;
        t.length = e + 1;
      }
      function F(t) {
        for (var e = new Array(t), r = -1; ++r < t; )
          e[r] = 0;
        return e;
      }
      function E(t) {
        return t > 0 ? Math.floor(t) : Math.ceil(t);
      }
      function a(t, e) {
        var r = t.length, n = e.length, u = new Array(r), i = 0, f = o, p, w;
        for (w = 0; w < n; w++)
          p = t[w] + e[w] + i, i = p >= f ? 1 : 0, u[w] = p - i * f;
        for (; w < r; )
          p = t[w] + i, i = p === f ? 1 : 0, u[w++] = p - i * f;
        return i > 0 && u.push(i), u;
      }
      function g(t, e) {
        return t.length >= e.length ? a(t, e) : a(e, t);
      }
      function L(t, e) {
        var r = t.length, n = new Array(r), u = o, i, f;
        for (f = 0; f < r; f++)
          i = t[f] - u + e, e = Math.floor(i / u), n[f] = i - e * u, e += 1;
        for (; e > 0; )
          n[f++] = e % u, e = Math.floor(e / u);
        return n;
      }
      l.prototype.add = function(t) {
        var e = B(t);
        if (this.sign !== e.sign)
          return this.subtract(e.negate());
        var r = this.value, n = e.value;
        return e.isSmall ? new l(L(r, Math.abs(n)), this.sign) : new l(g(r, n), this.sign);
      }, l.prototype.plus = l.prototype.add, d.prototype.add = function(t) {
        var e = B(t), r = this.value;
        if (r < 0 !== e.sign)
          return this.subtract(e.negate());
        var n = e.value;
        if (e.isSmall) {
          if (k(r + n)) return new d(r + n);
          n = H(Math.abs(n));
        }
        return new l(L(n, Math.abs(r)), r < 0);
      }, d.prototype.plus = d.prototype.add, v.prototype.add = function(t) {
        return new v(this.value + B(t).value);
      }, v.prototype.plus = v.prototype.add;
      function b(t, e) {
        var r = t.length, n = e.length, u = new Array(r), i = 0, f = o, p, w;
        for (p = 0; p < n; p++)
          w = t[p] - i - e[p], w < 0 ? (w += f, i = 1) : i = 0, u[p] = w;
        for (p = n; p < r; p++) {
          if (w = t[p] - i, w < 0) w += f;
          else {
            u[p++] = w;
            break;
          }
          u[p] = w;
        }
        for (; p < r; p++)
          u[p] = t[p];
        return U(u), u;
      }
      function O(t, e, r) {
        var n;
        return J(t, e) >= 0 ? n = b(t, e) : (n = b(e, t), r = !r), n = $(n), typeof n == "number" ? (r && (n = -n), new d(n)) : new l(n, r);
      }
      function I(t, e, r) {
        var n = t.length, u = new Array(n), i = -e, f = o, p, w;
        for (p = 0; p < n; p++)
          w = t[p] + i, i = Math.floor(w / f), w %= f, u[p] = w < 0 ? w + f : w;
        return u = $(u), typeof u == "number" ? (r && (u = -u), new d(u)) : new l(u, r);
      }
      l.prototype.subtract = function(t) {
        var e = B(t);
        if (this.sign !== e.sign)
          return this.add(e.negate());
        var r = this.value, n = e.value;
        return e.isSmall ? I(r, Math.abs(n), this.sign) : O(r, n, this.sign);
      }, l.prototype.minus = l.prototype.subtract, d.prototype.subtract = function(t) {
        var e = B(t), r = this.value;
        if (r < 0 !== e.sign)
          return this.add(e.negate());
        var n = e.value;
        return e.isSmall ? new d(r - n) : I(n, Math.abs(r), r >= 0);
      }, d.prototype.minus = d.prototype.subtract, v.prototype.subtract = function(t) {
        return new v(this.value - B(t).value);
      }, v.prototype.minus = v.prototype.subtract, l.prototype.negate = function() {
        return new l(this.value, !this.sign);
      }, d.prototype.negate = function() {
        var t = this.sign, e = new d(-this.value);
        return e.sign = !t, e;
      }, v.prototype.negate = function() {
        return new v(-this.value);
      }, l.prototype.abs = function() {
        return new l(this.value, !1);
      }, d.prototype.abs = function() {
        return new d(Math.abs(this.value));
      }, v.prototype.abs = function() {
        return new v(this.value >= 0 ? this.value : -this.value);
      };
      function R(t, e) {
        var r = t.length, n = e.length, u = r + n, i = F(u), f = o, p, w, x, A, C;
        for (x = 0; x < r; ++x) {
          A = t[x];
          for (var P = 0; P < n; ++P)
            C = e[P], p = A * C + i[x + P], w = Math.floor(p / f), i[x + P] = p - w * f, i[x + P + 1] += w;
        }
        return U(i), i;
      }
      function X(t, e) {
        var r = t.length, n = new Array(r), u = o, i = 0, f, p;
        for (p = 0; p < r; p++)
          f = t[p] * e + i, i = Math.floor(f / u), n[p] = f - i * u;
        for (; i > 0; )
          n[p++] = i % u, i = Math.floor(i / u);
        return n;
      }
      function V(t, e) {
        for (var r = []; e-- > 0; ) r.push(0);
        return r.concat(t);
      }
      function T(t, e) {
        var r = Math.max(t.length, e.length);
        if (r <= 30) return R(t, e);
        r = Math.ceil(r / 2);
        var n = t.slice(r), u = t.slice(0, r), i = e.slice(r), f = e.slice(0, r), p = T(u, f), w = T(n, i), x = T(g(u, n), g(f, i)), A = g(g(p, V(b(b(x, p), w), r)), V(w, 2 * r));
        return U(A), A;
      }
      function W(t, e) {
        return -0.012 * t - 0.012 * e + 15e-6 * t * e > 0;
      }
      l.prototype.multiply = function(t) {
        var e = B(t), r = this.value, n = e.value, u = this.sign !== e.sign, i;
        if (e.isSmall) {
          if (n === 0) return M[0];
          if (n === 1) return this;
          if (n === -1) return this.negate();
          if (i = Math.abs(n), i < o)
            return new l(X(r, i), u);
          n = H(i);
        }
        return W(r.length, n.length) ? new l(T(r, n), u) : new l(R(r, n), u);
      }, l.prototype.times = l.prototype.multiply;
      function q(t, e, r) {
        return t < o ? new l(X(e, t), r) : new l(R(e, H(t)), r);
      }
      d.prototype._multiplyBySmall = function(t) {
        return k(t.value * this.value) ? new d(t.value * this.value) : q(Math.abs(t.value), H(Math.abs(this.value)), this.sign !== t.sign);
      }, l.prototype._multiplyBySmall = function(t) {
        return t.value === 0 ? M[0] : t.value === 1 ? this : t.value === -1 ? this.negate() : q(Math.abs(t.value), this.value, this.sign !== t.sign);
      }, d.prototype.multiply = function(t) {
        return B(t)._multiplyBySmall(this);
      }, d.prototype.times = d.prototype.multiply, v.prototype.multiply = function(t) {
        return new v(this.value * B(t).value);
      }, v.prototype.times = v.prototype.multiply;
      function a1(t) {
        var e = t.length, r = F(e + e), n = o, u, i, f, p, w;
        for (f = 0; f < e; f++) {
          p = t[f], i = 0 - p * p;
          for (var x = f; x < e; x++)
            w = t[x], u = 2 * (p * w) + r[f + x] + i, i = Math.floor(u / n), r[f + x] = u - i * n;
          r[f + e] = i;
        }
        return U(r), r;
      }
      l.prototype.square = function() {
        return new l(a1(this.value), !1);
      }, d.prototype.square = function() {
        var t = this.value * this.value;
        return k(t) ? new d(t) : new l(a1(H(Math.abs(this.value))), !1);
      }, v.prototype.square = function(t) {
        return new v(this.value * this.value);
      };
      function f1(t, e) {
        var r = t.length, n = e.length, u = o, i = F(e.length), f = e[n - 1], p = Math.ceil(u / (2 * f)), w = X(t, p), x = X(e, p), A, C, P, j, G, y1, g1;
        for (w.length <= r && w.push(0), x.push(0), f = x[n - 1], C = r - n; C >= 0; C--) {
          for (A = u - 1, w[C + n] !== f && (A = Math.floor((w[C + n] * u + w[C + n - 1]) / f)), P = 0, j = 0, y1 = x.length, G = 0; G < y1; G++)
            P += A * x[G], g1 = Math.floor(P / u), j += w[C + G] - (P - g1 * u), P = g1, j < 0 ? (w[C + G] = j + u, j = -1) : (w[C + G] = j, j = 0);
          for (; j !== 0; ) {
            for (A -= 1, P = 0, G = 0; G < y1; G++)
              P += w[C + G] - u + x[G], P < 0 ? (w[C + G] = P + u, P = 0) : (w[C + G] = P, P = 1);
            j += P;
          }
          i[C] = A;
        }
        return w = D(w, p)[0], [$(i), $(w)];
      }
      function Y(t, e) {
        for (var r = t.length, n = e.length, u = [], i = [], f = o, p, w, x, A, C; r; ) {
          if (i.unshift(t[--r]), U(i), J(i, e) < 0) {
            u.push(0);
            continue;
          }
          w = i.length, x = i[w - 1] * f + i[w - 2], A = e[n - 1] * f + e[n - 2], w > n && (x = (x + 1) * f), p = Math.ceil(x / A);
          do {
            if (C = X(e, p), J(C, i) <= 0) break;
            p--;
          } while (p);
          u.push(p), i = b(i, C);
        }
        return u.reverse(), [$(u), $(i)];
      }
      function D(t, e) {
        var r = t.length, n = F(r), u = o, i, f, p, w;
        for (p = 0, i = r - 1; i >= 0; --i)
          w = p * u + t[i], f = E(w / e), p = w - f * e, n[i] = f | 0;
        return [n, p | 0];
      }
      function Z(t, e) {
        var r, n = B(e);
        if (S)
          return [new v(t.value / n.value), new v(t.value % n.value)];
        var u = t.value, i = n.value, f;
        if (i === 0) throw new Error("Cannot divide by zero");
        if (t.isSmall)
          return n.isSmall ? [new d(E(u / i)), new d(u % i)] : [M[0], t];
        if (n.isSmall) {
          if (i === 1) return [t, M[0]];
          if (i == -1) return [t.negate(), M[0]];
          var p = Math.abs(i);
          if (p < o) {
            r = D(u, p), f = $(r[0]);
            var w = r[1];
            return t.sign && (w = -w), typeof f == "number" ? (t.sign !== n.sign && (f = -f), [new d(f), new d(w)]) : [new l(f, t.sign !== n.sign), new d(w)];
          }
          i = H(p);
        }
        var x = J(u, i);
        if (x === -1) return [M[0], t];
        if (x === 0) return [M[t.sign === n.sign ? 1 : -1], M[0]];
        u.length + i.length <= 200 ? r = f1(u, i) : r = Y(u, i), f = r[0];
        var A = t.sign !== n.sign, C = r[1], P = t.sign;
        return typeof f == "number" ? (A && (f = -f), f = new d(f)) : f = new l(f, A), typeof C == "number" ? (P && (C = -C), C = new d(C)) : C = new l(C, P), [f, C];
      }
      l.prototype.divmod = function(t) {
        var e = Z(this, t);
        return {
          quotient: e[0],
          remainder: e[1]
        };
      }, v.prototype.divmod = d.prototype.divmod = l.prototype.divmod, l.prototype.divide = function(t) {
        return Z(this, t)[0];
      }, v.prototype.over = v.prototype.divide = function(t) {
        return new v(this.value / B(t).value);
      }, d.prototype.over = d.prototype.divide = l.prototype.over = l.prototype.divide, l.prototype.mod = function(t) {
        return Z(this, t)[1];
      }, v.prototype.mod = v.prototype.remainder = function(t) {
        return new v(this.value % B(t).value);
      }, d.prototype.remainder = d.prototype.mod = l.prototype.remainder = l.prototype.mod, l.prototype.pow = function(t) {
        var e = B(t), r = this.value, n = e.value, u, i, f;
        if (n === 0) return M[1];
        if (r === 0) return M[0];
        if (r === 1) return M[1];
        if (r === -1) return e.isEven() ? M[1] : M[-1];
        if (e.sign)
          return M[0];
        if (!e.isSmall) throw new Error("The exponent " + e.toString() + " is too large.");
        if (this.isSmall && k(u = Math.pow(r, n)))
          return new d(E(u));
        for (i = this, f = M[1]; n & !0 && (f = f.times(i), --n), n !== 0; )
          n /= 2, i = i.square();
        return f;
      }, d.prototype.pow = l.prototype.pow, v.prototype.pow = function(t) {
        var e = B(t), r = this.value, n = e.value, u = BigInt(0), i = BigInt(1), f = BigInt(2);
        if (n === u) return M[1];
        if (r === u) return M[0];
        if (r === i) return M[1];
        if (r === BigInt(-1)) return e.isEven() ? M[1] : M[-1];
        if (e.isNegative()) return new v(u);
        for (var p = this, w = M[1]; (n & i) === i && (w = w.times(p), --n), n !== u; )
          n /= f, p = p.square();
        return w;
      }, l.prototype.modPow = function(t, e) {
        if (t = B(t), e = B(e), e.isZero()) throw new Error("Cannot take modPow with modulus 0");
        var r = M[1], n = this.mod(e);
        for (t.isNegative() && (t = t.multiply(M[-1]), n = n.modInv(e)); t.isPositive(); ) {
          if (n.isZero()) return M[0];
          t.isOdd() && (r = r.multiply(n).mod(e)), t = t.divide(2), n = n.square().mod(e);
        }
        return r;
      }, v.prototype.modPow = d.prototype.modPow = l.prototype.modPow;
      function J(t, e) {
        if (t.length !== e.length)
          return t.length > e.length ? 1 : -1;
        for (var r = t.length - 1; r >= 0; r--)
          if (t[r] !== e[r]) return t[r] > e[r] ? 1 : -1;
        return 0;
      }
      l.prototype.compareAbs = function(t) {
        var e = B(t), r = this.value, n = e.value;
        return e.isSmall ? 1 : J(r, n);
      }, d.prototype.compareAbs = function(t) {
        var e = B(t), r = Math.abs(this.value), n = e.value;
        return e.isSmall ? (n = Math.abs(n), r === n ? 0 : r > n ? 1 : -1) : -1;
      }, v.prototype.compareAbs = function(t) {
        var e = this.value, r = B(t).value;
        return e = e >= 0 ? e : -e, r = r >= 0 ? r : -r, e === r ? 0 : e > r ? 1 : -1;
      }, l.prototype.compare = function(t) {
        if (t === 1 / 0)
          return -1;
        if (t === -1 / 0)
          return 1;
        var e = B(t), r = this.value, n = e.value;
        return this.sign !== e.sign ? e.sign ? 1 : -1 : e.isSmall ? this.sign ? -1 : 1 : J(r, n) * (this.sign ? -1 : 1);
      }, l.prototype.compareTo = l.prototype.compare, d.prototype.compare = function(t) {
        if (t === 1 / 0)
          return -1;
        if (t === -1 / 0)
          return 1;
        var e = B(t), r = this.value, n = e.value;
        return e.isSmall ? r == n ? 0 : r > n ? 1 : -1 : r < 0 !== e.sign ? r < 0 ? -1 : 1 : r < 0 ? 1 : -1;
      }, d.prototype.compareTo = d.prototype.compare, v.prototype.compare = function(t) {
        if (t === 1 / 0)
          return -1;
        if (t === -1 / 0)
          return 1;
        var e = this.value, r = B(t).value;
        return e === r ? 0 : e > r ? 1 : -1;
      }, v.prototype.compareTo = v.prototype.compare, l.prototype.equals = function(t) {
        return this.compare(t) === 0;
      }, v.prototype.eq = v.prototype.equals = d.prototype.eq = d.prototype.equals = l.prototype.eq = l.prototype.equals, l.prototype.notEquals = function(t) {
        return this.compare(t) !== 0;
      }, v.prototype.neq = v.prototype.notEquals = d.prototype.neq = d.prototype.notEquals = l.prototype.neq = l.prototype.notEquals, l.prototype.greater = function(t) {
        return this.compare(t) > 0;
      }, v.prototype.gt = v.prototype.greater = d.prototype.gt = d.prototype.greater = l.prototype.gt = l.prototype.greater, l.prototype.lesser = function(t) {
        return this.compare(t) < 0;
      }, v.prototype.lt = v.prototype.lesser = d.prototype.lt = d.prototype.lesser = l.prototype.lt = l.prototype.lesser, l.prototype.greaterOrEquals = function(t) {
        return this.compare(t) >= 0;
      }, v.prototype.geq = v.prototype.greaterOrEquals = d.prototype.geq = d.prototype.greaterOrEquals = l.prototype.geq = l.prototype.greaterOrEquals, l.prototype.lesserOrEquals = function(t) {
        return this.compare(t) <= 0;
      }, v.prototype.leq = v.prototype.lesserOrEquals = d.prototype.leq = d.prototype.lesserOrEquals = l.prototype.leq = l.prototype.lesserOrEquals, l.prototype.isEven = function() {
        return (this.value[0] & 1) === 0;
      }, d.prototype.isEven = function() {
        return (this.value & 1) === 0;
      }, v.prototype.isEven = function() {
        return (this.value & BigInt(1)) === BigInt(0);
      }, l.prototype.isOdd = function() {
        return (this.value[0] & 1) === 1;
      }, d.prototype.isOdd = function() {
        return (this.value & 1) === 1;
      }, v.prototype.isOdd = function() {
        return (this.value & BigInt(1)) === BigInt(1);
      }, l.prototype.isPositive = function() {
        return !this.sign;
      }, d.prototype.isPositive = function() {
        return this.value > 0;
      }, v.prototype.isPositive = d.prototype.isPositive, l.prototype.isNegative = function() {
        return this.sign;
      }, d.prototype.isNegative = function() {
        return this.value < 0;
      }, v.prototype.isNegative = d.prototype.isNegative, l.prototype.isUnit = function() {
        return !1;
      }, d.prototype.isUnit = function() {
        return Math.abs(this.value) === 1;
      }, v.prototype.isUnit = function() {
        return this.abs().value === BigInt(1);
      }, l.prototype.isZero = function() {
        return !1;
      }, d.prototype.isZero = function() {
        return this.value === 0;
      }, v.prototype.isZero = function() {
        return this.value === BigInt(0);
      }, l.prototype.isDivisibleBy = function(t) {
        var e = B(t);
        return e.isZero() ? !1 : e.isUnit() ? !0 : e.compareAbs(2) === 0 ? this.isEven() : this.mod(e).isZero();
      }, v.prototype.isDivisibleBy = d.prototype.isDivisibleBy = l.prototype.isDivisibleBy;
      function r1(t) {
        var e = t.abs();
        if (e.isUnit()) return !1;
        if (e.equals(2) || e.equals(3) || e.equals(5)) return !0;
        if (e.isEven() || e.isDivisibleBy(3) || e.isDivisibleBy(5)) return !1;
        if (e.lesser(49)) return !0;
      }
      function e1(t, e) {
        for (var r = t.prev(), n = r, u = 0, i, f, p; n.isEven(); ) n = n.divide(2), u++;
        t: for (f = 0; f < e.length; f++)
          if (!t.lesser(e[f]) && (p = h(e[f]).modPow(n, t), !(p.isUnit() || p.equals(r)))) {
            for (i = u - 1; i != 0; i--) {
              if (p = p.square().mod(t), p.isUnit()) return !1;
              if (p.equals(r)) continue t;
            }
            return !1;
          }
        return !0;
      }
      l.prototype.isPrime = function(t) {
        var e = r1(this);
        if (e !== s) return e;
        var r = this.abs(), n = r.bitLength();
        if (n <= 64)
          return e1(r, [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]);
        for (var u = Math.log(2) * n.toJSNumber(), i = Math.ceil(t === !0 ? 2 * Math.pow(u, 2) : u), f = [], p = 0; p < i; p++)
          f.push(h(p + 2));
        return e1(r, f);
      }, v.prototype.isPrime = d.prototype.isPrime = l.prototype.isPrime, l.prototype.isProbablePrime = function(t, e) {
        var r = r1(this);
        if (r !== s) return r;
        for (var n = this.abs(), u = t === s ? 5 : t, i = [], f = 0; f < u; f++)
          i.push(h.randBetween(2, n.minus(2), e));
        return e1(n, i);
      }, v.prototype.isProbablePrime = d.prototype.isProbablePrime = l.prototype.isProbablePrime, l.prototype.modInv = function(t) {
        for (var e = h.zero, r = h.one, n = B(t), u = this.abs(), i, f, p; !u.isZero(); )
          i = n.divide(u), f = e, p = n, e = r, n = u, r = f.subtract(i.multiply(r)), u = p.subtract(i.multiply(u));
        if (!n.isUnit()) throw new Error(this.toString() + " and " + t.toString() + " are not co-prime");
        return e.compare(0) === -1 && (e = e.add(t)), this.isNegative() ? e.negate() : e;
      }, v.prototype.modInv = d.prototype.modInv = l.prototype.modInv, l.prototype.next = function() {
        var t = this.value;
        return this.sign ? I(t, 1, this.sign) : new l(L(t, 1), this.sign);
      }, d.prototype.next = function() {
        var t = this.value;
        return t + 1 < c ? new d(t + 1) : new l(N, !1);
      }, v.prototype.next = function() {
        return new v(this.value + BigInt(1));
      }, l.prototype.prev = function() {
        var t = this.value;
        return this.sign ? new l(L(t, 1), !0) : I(t, 1, this.sign);
      }, d.prototype.prev = function() {
        var t = this.value;
        return t - 1 > -9007199254740992 ? new d(t - 1) : new l(N, !0);
      }, v.prototype.prev = function() {
        return new v(this.value - BigInt(1));
      };
      for (var K = [1]; 2 * K[K.length - 1] <= o; ) K.push(2 * K[K.length - 1]);
      var o1 = K.length, n1 = K[o1 - 1];
      function N1(t) {
        return Math.abs(t) <= o;
      }
      l.prototype.shiftLeft = function(t) {
        var e = B(t).toJSNumber();
        if (!N1(e))
          throw new Error(String(e) + " is too large for shifting.");
        if (e < 0) return this.shiftRight(-e);
        var r = this;
        if (r.isZero()) return r;
        for (; e >= o1; )
          r = r.multiply(n1), e -= o1 - 1;
        return r.multiply(K[e]);
      }, v.prototype.shiftLeft = d.prototype.shiftLeft = l.prototype.shiftLeft, l.prototype.shiftRight = function(t) {
        var e, r = B(t).toJSNumber();
        if (!N1(r))
          throw new Error(String(r) + " is too large for shifting.");
        if (r < 0) return this.shiftLeft(-r);
        for (var n = this; r >= o1; ) {
          if (n.isZero() || n.isNegative() && n.isUnit()) return n;
          e = Z(n, n1), n = e[1].isNegative() ? e[0].prev() : e[0], r -= o1 - 1;
        }
        return e = Z(n, K[r]), e[1].isNegative() ? e[0].prev() : e[0];
      }, v.prototype.shiftRight = d.prototype.shiftRight = l.prototype.shiftRight;
      function p1(t, e, r) {
        e = B(e);
        for (var n = t.isNegative(), u = e.isNegative(), i = n ? t.not() : t, f = u ? e.not() : e, p = 0, w = 0, x = null, A = null, C = []; !i.isZero() || !f.isZero(); )
          x = Z(i, n1), p = x[1].toJSNumber(), n && (p = n1 - 1 - p), A = Z(f, n1), w = A[1].toJSNumber(), u && (w = n1 - 1 - w), i = x[0], f = A[0], C.push(r(p, w));
        for (var P = r(n ? 1 : 0, u ? 1 : 0) !== 0 ? h(-1) : h(0), j = C.length - 1; j >= 0; j -= 1)
          P = P.multiply(n1).add(h(C[j]));
        return P;
      }
      l.prototype.not = function() {
        return this.negate().prev();
      }, v.prototype.not = d.prototype.not = l.prototype.not, l.prototype.and = function(t) {
        return p1(this, t, function(e, r) {
          return e & r;
        });
      }, v.prototype.and = d.prototype.and = l.prototype.and, l.prototype.or = function(t) {
        return p1(this, t, function(e, r) {
          return e | r;
        });
      }, v.prototype.or = d.prototype.or = l.prototype.or, l.prototype.xor = function(t) {
        return p1(this, t, function(e, r) {
          return e ^ r;
        });
      }, v.prototype.xor = d.prototype.xor = l.prototype.xor;
      var c1 = 1 << 30, U1 = (o & -1e7) * (o & -1e7) | c1;
      function h1(t) {
        var e = t.value, r = typeof e == "number" ? e | c1 : typeof e == "bigint" ? e | BigInt(c1) : e[0] + e[1] * o | U1;
        return r & -r;
      }
      function B1(t, e) {
        if (e.compareTo(t) <= 0) {
          var r = B1(t, e.square(e)), n = r.p, u = r.e, i = n.multiply(e);
          return i.compareTo(t) <= 0 ? { p: i, e: u * 2 + 1 } : { p: n, e: u * 2 };
        }
        return { p: h(1), e: 0 };
      }
      l.prototype.bitLength = function() {
        var t = this;
        return t.compareTo(h(0)) < 0 && (t = t.negate().subtract(h(1))), t.compareTo(h(0)) === 0 ? h(0) : h(B1(t, h(2)).e).add(h(1));
      }, v.prototype.bitLength = d.prototype.bitLength = l.prototype.bitLength;
      function x1(t, e) {
        return t = B(t), e = B(e), t.greater(e) ? t : e;
      }
      function d1(t, e) {
        return t = B(t), e = B(e), t.lesser(e) ? t : e;
      }
      function k1(t, e) {
        if (t = B(t).abs(), e = B(e).abs(), t.equals(e)) return t;
        if (t.isZero()) return e;
        if (e.isZero()) return t;
        for (var r = M[1], n, u; t.isEven() && e.isEven(); )
          n = d1(h1(t), h1(e)), t = t.divide(n), e = e.divide(n), r = r.multiply(n);
        for (; t.isEven(); )
          t = t.divide(h1(t));
        do {
          for (; e.isEven(); )
            e = e.divide(h1(e));
          t.greater(e) && (u = e, e = t, t = u), e = e.subtract(t);
        } while (!e.isZero());
        return r.isUnit() ? t : t.multiply(r);
      }
      function F1(t, e) {
        return t = B(t).abs(), e = B(e).abs(), t.divide(k1(t, e)).multiply(e);
      }
      function V1(t, e, r) {
        t = B(t), e = B(e);
        var n = r || Math.random, u = d1(t, e), i = x1(t, e), f = i.subtract(u).add(1);
        if (f.isSmall) return u.add(Math.floor(n() * f));
        for (var p = s1(f, o).value, w = [], x = !0, A = 0; A < p.length; A++) {
          var C = x ? p[A] + (A + 1 < p.length ? p[A + 1] / o : 0) : o, P = E(n() * C);
          w.push(P), P < p[A] && (x = !1);
        }
        return u.add(M.fromArray(w, o, !1));
      }
      var W1 = function(t, e, r, n) {
        r = r || _, t = String(t), n || (t = t.toLowerCase(), r = r.toLowerCase());
        var u = t.length, i, f = Math.abs(e), p = {};
        for (i = 0; i < r.length; i++)
          p[r[i]] = i;
        for (i = 0; i < u; i++) {
          var w = t[i];
          if (w !== "-" && w in p && p[w] >= f) {
            if (w === "1" && f === 1) continue;
            throw new Error(w + " is not a valid digit in base " + e + ".");
          }
        }
        e = B(e);
        var x = [], A = t[0] === "-";
        for (i = A ? 1 : 0; i < t.length; i++) {
          var w = t[i];
          if (w in p) x.push(B(p[w]));
          else if (w === "<") {
            var C = i;
            do
              i++;
            while (t[i] !== ">" && i < t.length);
            x.push(B(t.slice(C + 1, i)));
          } else throw new Error(w + " is not a valid character");
        }
        return E1(x, e, A);
      };
      function E1(t, e, r) {
        var n = M[0], u = M[1], i;
        for (i = t.length - 1; i >= 0; i--)
          n = n.add(t[i].times(u)), u = u.times(e);
        return r ? n.negate() : n;
      }
      function G1(t, e) {
        return e = e || _, t < e.length ? e[t] : "<" + t + ">";
      }
      function s1(t, e) {
        if (e = h(e), e.isZero()) {
          if (t.isZero()) return { value: [0], isNegative: !1 };
          throw new Error("Cannot convert nonzero numbers to base 0.");
        }
        if (e.equals(-1)) {
          if (t.isZero()) return { value: [0], isNegative: !1 };
          if (t.isNegative())
            return {
              value: [].concat.apply(
                [],
                Array.apply(null, Array(-t.toJSNumber())).map(Array.prototype.valueOf, [1, 0])
              ),
              isNegative: !1
            };
          var r = Array.apply(null, Array(t.toJSNumber() - 1)).map(Array.prototype.valueOf, [0, 1]);
          return r.unshift([1]), {
            value: [].concat.apply([], r),
            isNegative: !1
          };
        }
        var n = !1;
        if (t.isNegative() && e.isPositive() && (n = !0, t = t.abs()), e.isUnit())
          return t.isZero() ? { value: [0], isNegative: !1 } : {
            value: Array.apply(null, Array(t.toJSNumber())).map(Number.prototype.valueOf, 1),
            isNegative: n
          };
        for (var u = [], i = t, f; i.isNegative() || i.compareAbs(e) >= 0; ) {
          f = i.divmod(e), i = f.quotient;
          var p = f.remainder;
          p.isNegative() && (p = e.minus(p).abs(), i = i.next()), u.push(p.toJSNumber());
        }
        return u.push(i.toJSNumber()), { value: u.reverse(), isNegative: n };
      }
      function C1(t, e, r) {
        var n = s1(t, e);
        return (n.isNegative ? "-" : "") + n.value.map(function(u) {
          return G1(u, r);
        }).join("");
      }
      l.prototype.toArray = function(t) {
        return s1(this, t);
      }, d.prototype.toArray = function(t) {
        return s1(this, t);
      }, v.prototype.toArray = function(t) {
        return s1(this, t);
      }, l.prototype.toString = function(t, e) {
        if (t === s && (t = 10), t !== 10 || e) return C1(this, t, e);
        for (var r = this.value, n = r.length, u = String(r[--n]), i = "0000000", f; --n >= 0; )
          f = String(r[n]), u += i.slice(f.length) + f;
        var p = this.sign ? "-" : "";
        return p + u;
      }, d.prototype.toString = function(t, e) {
        return t === s && (t = 10), t != 10 || e ? C1(this, t, e) : String(this.value);
      }, v.prototype.toString = d.prototype.toString, v.prototype.toJSON = l.prototype.toJSON = d.prototype.toJSON = function() {
        return this.toString();
      }, l.prototype.valueOf = function() {
        return parseInt(this.toString(), 10);
      }, l.prototype.toJSNumber = l.prototype.valueOf, d.prototype.valueOf = function() {
        return this.value;
      }, d.prototype.toJSNumber = d.prototype.valueOf, v.prototype.valueOf = v.prototype.toJSNumber = function() {
        return parseInt(this.toString(), 10);
      };
      function q1(t) {
        if (k(+t)) {
          var e = +t;
          if (e === E(e))
            return S ? new v(BigInt(e)) : new d(e);
          throw new Error("Invalid integer: " + t);
        }
        var r = t[0] === "-";
        r && (t = t.slice(1));
        var n = t.split(/e/i);
        if (n.length > 2) throw new Error("Invalid integer: " + n.join("e"));
        if (n.length === 2) {
          var u = n[1];
          if (u[0] === "+" && (u = u.slice(1)), u = +u, u !== E(u) || !k(u)) throw new Error("Invalid integer: " + u + " is not a valid exponent.");
          var i = n[0], f = i.indexOf(".");
          if (f >= 0 && (u -= i.length - f - 1, i = i.slice(0, f) + i.slice(f + 1)), u < 0) throw new Error("Cannot include negative exponent part for integers");
          i += new Array(u + 1).join("0"), t = i;
        }
        var p = /^([0-9][0-9]*)$/.test(t);
        if (!p) throw new Error("Invalid integer: " + t);
        if (S)
          return new v(BigInt(r ? "-" + t : t));
        for (var w = [], x = t.length, A = y, C = x - A; x > 0; )
          w.push(+t.slice(C, x)), C -= A, C < 0 && (C = 0), x -= A;
        return U(w), new l(w, r);
      }
      function K1(t) {
        if (S)
          return new v(BigInt(t));
        if (k(t)) {
          if (t !== E(t)) throw new Error(t + " is not an integer.");
          return new d(t);
        }
        return q1(t.toString());
      }
      function B(t) {
        return typeof t == "number" ? K1(t) : typeof t == "string" ? q1(t) : typeof t == "bigint" ? new v(t) : t;
      }
      for (var i1 = 0; i1 < 1e3; i1++)
        M[i1] = B(i1), i1 > 0 && (M[-i1] = B(-i1));
      return M.one = M[1], M.zero = M[0], M.minusOne = M[-1], M.max = x1, M.min = d1, M.gcd = k1, M.lcm = F1, M.isInstance = function(t) {
        return t instanceof l || t instanceof d || t instanceof v;
      }, M.randBetween = V1, M.fromArray = function(t, e, r) {
        return E1(t.map(B), B(e || 10), r);
      }, M;
    }();
    m.hasOwnProperty("exports") && (m.exports = h);
  }(v1)), v1.exports;
}
var u0 = s0();
const z = /* @__PURE__ */ o0(u0), u1 = 16;
z(
  "21888242871839275222246405745257275088548364400416034343698204186575808495617"
);
function a0(m) {
  const h = Math.sin(m) * 1e4;
  return h - Math.floor(h);
}
const S1 = 65536;
let h0 = 1;
const l0 = () => a0(h0++), I1 = [];
for (let m = 0; m < S1; m += 1)
  I1.push({
    idx: m,
    rand: l0()
  });
I1.sort((m, h) => m.rand - h.rand);
const f0 = I1.map((m) => m.idx), p0 = Array(S1).fill(0);
for (let m = 0; m < S1; m += 1)
  p0[f0[m]] = m;
/**
 * @license Fraction.js v4.0.12 09/09/2015
 * http://www.xarg.org/2014/03/rational-numbers-in-javascript/
 *
 * Copyright (c) 2015, Robert Eisele (robert@xarg.org)
 * Dual licensed under the MIT or GPL Version 2 licenses.
 **/
const { Fraction: t1 } = function(m) {
  function h() {
    const a = Error.apply(this, arguments);
    a.name = this.name = name, this.stack = a.stack, this.message = a.message;
  }
  BigInt || (BigInt = function(a) {
    return a;
  });
  const s = BigInt(1), o = BigInt(0), y = BigInt(10), c = BigInt(2), N = BigInt(5), _ = BigInt(2e3), S = {
    s,
    n: o,
    d: s
  };
  function M(a) {
    function g() {
    }
    return g.prototype = Error.prototype, h.prototype = new g(), h;
  }
  const l = E.DivisionByZero = M(), d = E.InvalidParameter = M();
  function v(a, g) {
    try {
      a = BigInt(a);
    } catch {
      throw new d();
    }
    return a * g;
  }
  const k = function(a, g) {
    let L = o, b = s, O = s;
    if (a != null) if (g !== void 0)
      L = BigInt(a), b = BigInt(g), O = L * b;
    else if (typeof a == "object") {
      if ("d" in a && "n" in a)
        L = BigInt(a.n), b = BigInt(a.d), "s" in a && (L *= BigInt(a.s));
      else if (0 in a)
        L = BigInt(a[0]), 1 in a && (b = BigInt(a[1]));
      else if (a instanceof BigInt)
        L = BigInt(a);
      else
        throw new d();
      O = L * b;
    } else if (typeof a == "number") {
      if (isNaN(a))
        throw new d();
      if (a < 0 && (O = -s, a = -a), a % 1 === 0)
        L = BigInt(a);
      else if (a > 0) {
        let I = 1, R = 0, X = 1, V = 1, T = 1, W = 1e7;
        for (a >= 1 && (I = 10 ** Math.floor(1 + Math.log10(a)), a /= I); X <= W && T <= W; ) {
          let q = (R + V) / (X + T);
          if (a === q) {
            X + T <= W ? (L = R + V, b = X + T) : T > X ? (L = V, b = T) : (L = R, b = X);
            break;
          } else
            a > q ? (R += V, X += T) : (V += R, T += X), X > W ? (L = V, b = T) : (L = R, b = X);
        }
        L = BigInt(L) * BigInt(I), b = BigInt(b);
      } else isNaN(a) && (b = L = NaN);
    } else if (typeof a == "string") {
      let I = 0, R = o, X = o, V = o, T = s, W = s, q = a.match(/\d+|./g);
      if (q === null) throw new d();
      if (q[I] === "-" ? (O = -s, I++) : q[I] === "+" && I++, q.length === I + 1 ? X = v(q[I++], O) : q[I + 1] === "." || q[I] === "." ? (q[I] !== "." && (R = v(q[I++], O)), I++, (I + 1 === q.length || q[I + 1] === "(" && q[I + 3] === ")" || q[I + 1] === "'" && q[I + 3] === "'") && (X = v(q[I], O), T = y ** BigInt(q[I].length), I++), (q[I] === "(" && q[I + 2] === ")" || q[I] === "'" && q[I + 2] === "'") && (V = v(q[I + 1], O), W = y ** BigInt(q[I + 1].length) - s, I += 3)) : q[I + 1] === "/" || q[I + 1] === ":" ? (X = v(q[I], O), T = v(q[I + 2], s), I += 3) : q[I + 3] === "/" && q[I + 1] === " " && (R = v(q[I], O), X = v(q[I + 2], O), T = v(q[I + 4], s), I += 5), q.length <= I)
        b = T * W, O = /* void */
        L = V + b * R + W * X;
      else
        throw new d();
    } else
      throw new d();
    if (b === o)
      throw new l();
    S.s = O < o ? -s : s, S.n = L < o ? -L : L, S.d = b < o ? -b : b;
  };
  function H(a, g, L) {
    let b = s;
    for (; g > o; a = a * a % L, g >>= s)
      g & s && (b = b * a % L);
    return b;
  }
  function $(a, g) {
    for (; g % c === o; g /= c)
      ;
    for (; g % N === o; g /= N)
      ;
    if (g === s)
      return o;
    let L = y % g, b = s;
    for (; L !== s; b++)
      if (L = L * y % g, b > _) return o;
    return b;
  }
  function U(a, g, L) {
    let b = s, O = H(y, L, g);
    for (let I = 0; I < 300; I++) {
      if (b === O) return BigInt(I);
      b = b * y % g, O = O * y % g;
    }
    return 0;
  }
  function F(a, g) {
    if (!a) return g;
    if (!g) return a;
    for (; ; ) {
      if (a %= g, !a) return g;
      if (g %= a, !g) return a;
    }
  }
  function E(a, g) {
    if (!(this instanceof E))
      return new E(a, g);
    k(a, g), a = F(S.d, S.n), this.s = S.s, this.n = S.n / a | o, this.d = S.d / a | o;
  }
  return E.prototype = {
    s,
    n: o,
    d: s,
    /**
     * Calculates the absolute value
     *
     * Ex: new Fraction(-4).abs() => 4
     **/
    abs: function() {
      return new E(this.n, this.d);
    },
    /**
     * Inverts the sign of the current fraction
     *
     * Ex: new Fraction(-4).neg() => 4
     **/
    neg: function() {
      return new E(-this.s * this.n, this.d);
    },
    /**
     * Adds two rational numbers
     *
     * Ex: new Fraction({n: 2, d: 3}).add("14.9") => 467 / 30
     **/
    add: function(a, g) {
      return k(a, g), new E(
        this.s * this.n * S.d + S.s * this.d * S.n,
        this.d * S.d
      );
    },
    /**
     * Subtracts two rational numbers
     *
     * Ex: new Fraction({n: 2, d: 3}).add("14.9") => -427 / 30
     **/
    sub: function(a, g) {
      return k(a, g), new E(
        this.s * this.n * S.d - S.s * this.d * S.n,
        this.d * S.d
      );
    },
    /**
     * Multiplies two rational numbers
     *
     * Ex: new Fraction("-17.(345)").mul(3) => 5776 / 111
     **/
    mul: function(a, g) {
      return k(a, g), new E(
        this.s * S.s * this.n * S.n,
        this.d * S.d
      );
    },
    /**
     * Divides two rational numbers
     *
     * Ex: new Fraction("-17.(345)").inverse().div(3)
     **/
    div: function(a, g) {
      return k(a, g), new E(
        this.s * S.s * this.n * S.d,
        this.d * S.n
      );
    },
    /**
     * Clones the actual object
     *
     * Ex: new Fraction("-17.(345)").clone()
     **/
    clone: function() {
      return new E(this);
    },
    /**
     * Calculates the modulo of two rational numbers - a more precise fmod
     *
     * Ex: new Fraction('4.(3)').mod([7, 8]) => (13/3) % (7/8) = (5/6)
     **/
    mod: function(a, g) {
      return a === void 0 ? new E(this.s * this.n % this.d, 1) : (k(a, g), S.n === 0 && this.d === 0 && E(0, 0), new E(
        this.s * (S.d * this.n) % (S.n * this.d),
        S.d * this.d
      ));
    },
    /**
     * Calculates the fractional gcd of two rational numbers
     *
     * Ex: new Fraction(5,8).gcd(3,7) => 1/56
     */
    gcd: function(a, g) {
      return k(a, g), new E(
        F(S.n, this.n) * F(S.d, this.d),
        S.d * this.d
      );
    },
    /**
     * Calculates the fractional lcm of two rational numbers
     *
     * Ex: new Fraction(5,8).lcm(3,7) => 15
     */
    lcm: function(a, g) {
      return k(a, g), S.n === o && this.n === o ? new E() : new E(
        S.n * this.n,
        F(S.n, this.n) * F(S.d, this.d)
      );
    },
    /**
     * Gets the inverse of the fraction, means numerator and denominator are exchanged
     *
     * Ex: new Fraction([-3, 4]).inverse() => -4 / 3
     **/
    inverse: function() {
      return new E(this.s * this.d, this.n);
    },
    /**
     * Calculates the fraction to some integer exponent
     *
     * Ex: new Fraction(-1,2).pow(-3) => -8
     */
    pow: function(a) {
      return a < 0 ? new E(
        (this.s * this.d) ** BigInt(-a),
        this.n ** BigInt(-a)
      ) : new E(
        (this.s * this.n) ** BigInt(+a),
        this.d ** BigInt(+a)
      );
    },
    /**
     * Check if two rational numbers are the same
     *
     * Ex: new Fraction(19.6).equals([98, 5]);
     **/
    equals: function(a, g) {
      return k(a, g), this.s * this.n * S.d === S.s * S.n * this.d;
    },
    /**
     * Check if two rational numbers are the same
     *
     * Ex: new Fraction(19.6).equals([98, 5]);
     **/
    compare: function(a, g) {
      k(a, g);
      let L = this.s * this.n * S.d - S.s * S.n * this.d;
      return (o < L) - (L < o);
    },
    /**
     * Calculates the ceil of a rational number
     *
     * Ex: new Fraction('4.(3)').ceil() => (5 / 1)
     **/
    ceil: function(a) {
      return a = 10 ** Number(a || 0), new E(
        Math.ceil(a * Number(this.s * this.n) / Number(this.d)),
        a
      );
    },
    /**
     * Calculates the floor of a rational number
     *
     * Ex: new Fraction('4.(3)').floor() => (4 / 1)
     **/
    floor: function(a) {
      return a = 10 ** Number(a || 0), new E(
        Math.floor(
          a * Number(this.s * this.n) / Number(this.d)
        ),
        a
      );
    },
    /**
     * Rounds a rational numbers
     *
     * Ex: new Fraction('4.(3)').round() => (4 / 1)
     **/
    round: function(a) {
      return a = 10 ** Number(a || 0), new E(
        Math.round(
          a * Number(this.s * this.n) / Number(this.d)
        ),
        a
      );
    },
    /**
     * Check if two rational numbers are divisible
     *
     * Ex: new Fraction(19.6).divisible(1.5);
     */
    divisible: function(a, g) {
      return k(a, g), !(!(S.n * this.d) || this.n * S.d % (S.n * this.d));
    },
    /**
     * Returns a decimal representation of the fraction
     *
     * Ex: new Fraction("100.'91823'").valueOf() => 100.91823918239183
     **/
    valueOf: function() {
      return Number(this.s * this.n) / Number(this.d);
    },
    /**
     * Creates a string representation of a fraction with all digits
     *
     * Ex: new Fraction("100.'91823'").toString() => "100.(91823)"
     **/
    toString: function(a) {
      let g = this.n, L = this.d;
      a = a || 15;
      let b = $(g, L), O = U(g, L, b), I = this.s < o ? "-" : "";
      if (I += g / L | o, g %= L, g *= y, g && (I += "."), b) {
        for (let R = O; R--; )
          I += g / L | o, g %= L, g *= y;
        I += "(";
        for (let R = b; R--; )
          I += g / L | o, g %= L, g *= y;
        I += ")";
      } else
        for (let R = a; g && R--; )
          I += g / L | o, g %= L, g *= y;
      return I;
    },
    /**
     * Returns a string-fraction representation of a Fraction object
     *
     * Ex: new Fraction("1.'3'").toFraction() => "4 1/3"
     **/
    toFraction: function(a) {
      let g = this.n, L = this.d, b = this.s < o ? "-" : "";
      if (L === s)
        b += g;
      else {
        let O = g / L | o;
        a && O > o && (b += O, b += " ", g %= L), b += g, b += "/", b += L;
      }
      return b;
    },
    /**
     * Returns a latex representation of a Fraction object
     *
     * Ex: new Fraction("1.'3'").toLatex() => "\frac{4}{3}"
     **/
    toLatex: function(a) {
      let g = this.n, L = this.d, b = this.s < o ? "-" : "";
      if (L === s)
        b += g;
      else {
        let O = g / L | o;
        a && O > o && (b += O, g %= L), b += "\\frac{", b += g, b += "}{", b += L, b += "}";
      }
      return b;
    },
    /**
     * Returns an array of continued fraction elements
     *
     * Ex: new Fraction("7/8").toContinued() => [0,1,7]
     */
    toContinued: function() {
      let a = this.n, g = this.d, L = [];
      do {
        L.push(a / g | o);
        let b = a % g;
        a = g, g = b;
      } while (a !== s);
      return L;
    },
    simplify: function(a) {
      let g = this.abs().toContinued();
      a = a || 1e-3;
      function L(b) {
        return b.length === 1 ? new E(b[0]) : L(b.slice(1)).inverse().add(b[0]);
      }
      for (let b = 0; b < g.length; b++) {
        let O = L(g.slice(0, b + 1));
        if (O.sub(this.abs()).abs().valueOf() < a)
          return O.mul(this.s);
      }
      return this;
    }
  }, E.default = E, E.Fraction = E, {
    Fraction: E,
    errorConstructor: h
  };
}(), c0 = [
  "0",
  "7120861356467848435263064379192047478074060781135320967663101236819528304084",
  "5024705281721889198577876690145313457398658950011302225525409148828000436681",
  "17980351014018068290387269214713820287804403312720763401943303895585469787384",
  "19886576439381707240399940949310933992335779767309383709787331470398675714258",
  "1213715278223786725806155661738676903520350859678319590331207960381534602599",
  "18162138253399958831050545255414688239130588254891200470934232514682584734511",
  "7667462281466170157858259197976388676420847047604921256361474169980037581876",
  "7207551498477838452286210989212982851118089401128156132319807392460388436957",
  "9864183311657946807255900203841777810810224615118629957816193727554621093838",
  "4798196928559910300796064665904583125427459076060519468052008159779219347957",
  "17387238494588145257484818061490088963673275521250153686214197573695921400950",
  "10005334761930299057035055370088813230849810566234116771751925093634136574742",
  "11897542014760736209670863723231849628230383119798486487899539017466261308762",
  "16771780563523793011283273687253985566177232886900511371656074413362142152543",
  "749264854018824809464168489785113337925400687349357088413132714480582918506",
  "3683645737503705042628598550438395339383572464204988015434959428676652575331",
  "7556750851783822914673316211129907782679509728346361368978891584375551186255",
  "20391289379084797414557439284689954098721219201171527383291525676334308303023",
  "18146517657445423462330854383025300323335289319277199154920964274562014376193",
  "8080173465267536232534446836148661251987053305394647905212781979099916615292",
  "10796443006899450245502071131975731672911747129805343722228413358507805531141",
  "5404287610364961067658660283245291234008692303120470305032076412056764726509",
  "4623894483395123520243967718315330178025957095502546813929290333264120223168",
  "16845753148201777192406958674202574751725237939980634861948953189320362207797",
  "4622170486584704769521001011395820886029808520586507873417553166762370293671",
  "16688277490485052681847773549197928630624828392248424077804829676011512392564",
  "11878652861183667748838188993669912629573713271883125458838494308957689090959",
  "2436445725746972287496138382764643208791713986676129260589667864467010129482",
  "1888098689545151571063267806606510032698677328923740058080630641742325067877",
  "148924106504065664829055598316821983869409581623245780505601526786791681102",
  "18875020877782404439294079398043479420415331640996249745272087358069018086569",
  "15189693413320228845990326214136820307649565437237093707846682797649429515840",
  "19669450123472657781282985229369348220906547335081730205028099210442632534079",
  "5521922218264623411380547905210139511350706092570900075727555783240701821773",
  "4144769320246558352780591737261172907511489963810975650573703217887429086546",
  "10097732913112662248360143041019433907849917041759137293018029019134392559350",
  "1720059427972723034107765345743336447947522473310069975142483982753181038321",
  "6302388219880227251325608388535181451187131054211388356563634768253301290116",
  "6745410632962119604799318394592010194450845483518862700079921360015766217097",
  "10858157235265583624235850660462324469799552996870780238992046963007491306222",
  "20241898894740093733047052816576694435372877719072347814065227797906130857593",
  "10165780782761211520836029617746977303303335603838343292431760011576528327409",
  "2832093654883670345969792724123161241696170611611744759675180839473215203706",
  "153011722355526826233082383360057587249818749719433916258246100068258954737",
  "20196970640587451358539129330170636295243141659030208529338914906436009086943",
  "3180973917010545328313139835982464870638521890385603025657430208141494469656",
  "17198004293191777441573635123110935015228014028618868252989374962722329283022",
  "7642160509228669138628515458941659189680509753651629476399516332224325757132",
  "19346204940546791021518535594447257347218878114049998691060016493806845179755",
  "11501810868606870391127866188394535330696206817602260610801897042898616817272",
  "3113973447392053821824427670386252797811804954746053461397972968381571297505",
  "6545064306297957002139416752334741502722251869537551068239642131448768236585",
  "5203908808704813498389265425172875593837960384349653691918590736979872578408",
  "2246692432011290582160062129070762007374502637007107318105405626910313810224",
  "11760570435432189127645691249600821064883781677693087773459065574359292849137",
  "5543749482491340532547407723464609328207990784853381797689466144924198391839",
  "8837549193990558762776520822018694066937602576881497343584903902880277769302",
  "12855514863299373699594410385788943772765811961581749194183533625311486462501",
  "5363660674689121676875069134269386492382220935599781121306637800261912519729",
  "13162342403579303950549728848130828093497701266240457479693991108217307949435",
  "916941639326869583414469202910306428966657806899788970948781207501251816730",
  "15618589556584434434009868216186115416835494805174158488636000580759692174228",
  "8959562060028569701043973060670353733575345393653685776974948916988033453971",
  "16390754464333401712265575949874369157699293840516802426621216808905079127650",
  "168282396747788514908709091757591226095443902501365500003618183905496160435",
  "8327443473179334761744301768309008451162322941906921742120510244986704677004",
  "17213012626801210615058753489149961717422101711567228037597150941152495100640",
  "10394369641533736715250242399198097296122982486516256408681925424076248952280",
  "17784386835392322654196171115293700800825771210400152504776806618892170162248",
  "16533189939837087893364000390641148516479148564190420358849587959161226782982",
  "18725396114211370207078434315900726338547621160475533496863298091023511945076",
  "7132325028834551397904855671244375895110341505383911719294705267624034122405",
  "148317947440800089795933930720822493695520852448386394775371401743494965187",
  "19001050671757720352890779127693793630251266879994702723636759889378387053056",
  "18824274411769830274877839365728651108434404855803844568234862945613766611460",
  "12771414330193951156383998390424063470766226667986423961689712557338777174205",
  "11332046574800279729678603488745295198038913503395629790213378101166488244657",
  "9607550223176946388146938069307456967842408600269548190739947540821716354749",
  "8756385288462344550200229174435953103162307705310807828651304665320046782583",
  "176061952957067086877570020242717222844908281373122372938833890096257042779",
  "12200212977482648306758992405065921724409841940671166017620928947866825250857",
  "10868453624107875516866146499877130701929063632959660262366632833504750028858",
  "2016095394399807253596787752134573207202567875457560571095586743878953450738",
  "21815578223768330433802113452339488275704145896544481092014911825656390567514",
  "4923772847693564777744725640710197015181591950368494148029046443433103381621",
  "1813584943682214789802230765734821149202472893379265320098816901270224589984",
  "10810123816265612772922113403831964815724109728287572256602010709288980656498",
  "1153669123397255702524721206511185557982017410156956216465120456256288427021",
  "5007518659266430200134478928344522649876467369278722765097865662497773767152",
  "2511432546938591792036639990606464315121646668029252285288323664350666551637",
  "32883284540320451295484135704808083452381176816565850047310272290579727564",
  "10484856914279112612610993418405543310546746652738541161791501150994088679557",
  "2026733759645519472558796412979210009170379159866522399881566309631434814953",
  "14731806221235869882801331463708736361296174006732553130708107037190460654379",
  "14740327483193277147065845135561988641238516852487657117813536909482068950652",
  "18787428285295558781869865751953016580493190547148386433580291216673009884554",
  "3804047064713122820157099453648459188816376755739202017447862327783289895072",
  "16709604795697901641948603019242067672006293290826991671766611326262532802914",
  "11061717085931490100602849654034280576915102867237101935487893025907907250695",
  "2821730726367472966906149684046356272806484545281639696873240305052362149654",
  "17467794879902895769410571945152708684493991588672014763135370927880883292655",
  "1571520786233540988201616650622796363168031165456869481368085474420849243232",
  "10041051776251223165849354194892664881051125330236567356945669006147134614302",
  "3981753758468103976812813304477670033098707002886030847251581853700311567551",
  "4365864398105436789177703571412645548020537580493599380018290523813331678900",
  "2391801327305361293476178683853802679507598622000359948432171562543560193350",
  "214219368547551689972421167733597094823289857206402800635962137077096090722",
  "18192064100315141084242006659317257023098826945893371479835220462302399655674",
  "15487549757142039139328911515400805508248576685795694919457041092150651939253",
  "10142447197759703415402259672441315777933858467700579946665223821199077641122",
  "11246573086260753259993971254725613211193686683988426513880826148090811891866",
  "6574066859860991369704567902211886840188702386542112593710271426704432301235",
  "11311085442652291634822798307831431035776248927202286895207125867542470350078",
  "20977948360215259915441258687649465618185769343138135384346964466965010873779",
  "792781492853909872425531014397300057232399608769451037135936617996830018501",
  "5027602491523497423798779154966735896562099398367163998686335127580757861872",
  "14595204575654316237672764823862241845410365278802914304953002937313300553572",
  "13973538843621261113924259058427434053808430378163734641175100160836376897004",
  "16395063164993626722686882727042150241125309409717445381854913964674649318585",
  "8465768840047024550750516678171433288207841931251654898809033371655109266663",
  "21345603324471810861925019445720576814602636473739003852898308205213912255830",
  "21171984405852590343970239018692870799717057961108910523876770029017785940991",
  "10761027113757988230637066281488532903174559953630210849190212601991063767647",
  "6678298831065390834922566306988418588227382406175769592902974103663687992230",
  "4993662582188632374202316265508850988596880036291765531885657575099537176757",
  "18364168158495573675698600238443218434246806358811328083953887470513967121206",
  "3506345610354615013737144848471391553141006285964325596214723571988011984829",
  "248732676202643792226973868626360612151424823368345645514532870586234380100",
  "10090204501612803176317709245679152331057882187411777688746797044706063410969",
  "21297149835078365363970699581821844234354988617890041296044775371855432973500",
  "16729368143229828574342820060716366330476985824952922184463387490091156065099",
  "4467191506765339364971058668792642195242197133011672559453028147641428433293",
  "8677548159358013363291014307402600830078662555833653517843708051504582990832",
  "1022951765127126818581466247360193856197472064872288389992480993218645055345",
  "1888195070251580606973417065636430294417895423429240431595054184472931224452",
  "4221265384902749246920810956363310125115516771964522748896154428740238579824",
  "2825393571154632139467378429077438870179957021959813965940638905853993971879",
  "19171031072692942278056619599721228021635671304612437350119663236604712493093",
  "10780807212297131186617505517708903709488273075252405602261683478333331220733",
  "18230936781133176044598070768084230333433368654744509969087239465125979720995",
  "16901065971871379877929280081392692752968612240624985552337779093292740763381",
  "146494141603558321291767829522948454429758543710648402457451799015963102253",
  "2492729278659146790410698334997955258248120870028541691998279257260289595548",
  "2204224910006646535594933495262085193210692406133533679934843341237521233504",
  "16062117410185840274616925297332331018523844434907012275592638570193234893570",
  "5894928453677122829055071981254202951712129328678534592916926069506935491729",
  "4947482739415078212217504789923078546034438919537985740403824517728200332286",
  "16143265650645676880461646123844627780378251900510645261875867423498913438066",
  "397690828254561723549349897112473766901585444153303054845160673059519614409",
  "11272653598912269895509621181205395118899451234151664604248382803490621227687",
  "15566927854306879444693061574322104423426072650522411176731130806720753591030",
  "14222898219492484180162096141564251903058269177856173968147960855133048449557",
  "16690275395485630428127725067513114066329712673106153451801968992299636791385",
  "3667030990325966886479548860429670833692690972701471494757671819017808678584",
  "21280039024501430842616328642522421302481259067470872421086939673482530783142",
  "15895485136902450169492923978042129726601461603404514670348703312850236146328",
  "7733050956302327984762132317027414325566202380840692458138724610131603812560",
  "438123800976401478772659663183448617575635636575786782566035096946820525816",
  "814913922521637742587885320797606426167962526342166512693085292151314976633",
  "12368712287081330853637674140264759478736012797026621876924395982504369598764",
  "2494806857395134874309386694756263421445039103814920780777601708371037591569",
  "16101132301514338989512946061786320637179843435886825102406248183507106312877",
  "6252650284989960032925831409804233477770646333900692286731621844532438095656",
  "9277135875276787021836189566799935097400042171346561246305113339462708861695",
  "10493603554686607050979497281838644324893776154179810893893660722522945589063",
  "8673089750662709235894359384294076697329948991010184356091130382437645649279",
  "9558393272910366944245875920138649617479779893610128634419086981339060613250",
  "19012287860122586147374214541764572282814469237161122489573881644994964647218",
  "9783723818270121678386992630754842961728702994964214799008457449989291229500",
  "15550788416669474113213749561488122552422887538676036667630838378023479382689",
  "15016165746156232864069722572047169071786333815661109750860165034341572904221",
  "6506225705710197163670556961299945987488979904603689017479840649664564978574",
  "10796631184889302076168355684722130903785890709107732067446714470783437829037",
  "19871836214837460419845806980869387567383718044439891735114283113359312279540",
  "20871081766843466343749609089986071784031203517506781251203251608363835140622",
  "5100105771517691442278432864090229416166996183792075307747582375962855820797",
  "8777887112076272395250620301071581171386440850451972412060638225741125310886",
  "5300440870136391278944213332144327695659161151625757537632832724102670898756",
  "1205448543652932944633962232545707633928124666868453915721030884663332604536",
  "5542499997310181530432302492142574333860449305424174466698068685590909336771",
  "11028094245762332275225364962905938096659249161369092798505554939952525894293",
  "19187314764836593118404597958543112407224947638377479622725713735224279297009",
  "17047263688548829001253658727764731047114098556534482052135734487985276987385",
  "19914849528178967155534624144358541535306360577227460456855821557421213606310",
  "2929658084700714257515872921366736697080475676508114973627124569375444665664",
  "15092262360719700162343163278648422751610766427236295023221516498310468956361",
  "21578580340755653236050830649990190843552802306886938815497471545814130084980",
  "1258781501221760320019859066036073675029057285507345332959539295621677296991",
  "3819598418157732134449049289585680301176983019643974929528867686268702720163",
  "8653175945487997845203439345797943132543211416447757110963967501177317426221",
  "6614652990340435611114076169697104582524566019034036680161902142028967568142",
  "19212515502973904821995111796203064175854996071497099383090983975618035391558",
  "18664315914479294273286016871365663486061896605232511201418576829062292269769",
  "11498264615058604317482574216318586415670903094838791165247179252175768794889",
  "10814026414212439999107945133852431304483604215416531759535467355316227331774",
  "17566185590731088197064706533119299946752127014428399631467913813769853431107",
  "14016139747289624978792446847000951708158212463304817001882956166752906714332",
  "8242601581342441750402731523736202888792436665415852106196418942315563860366",
  "9244680976345080074252591214216060854998619670381671198295645618515047080988",
  "12216779172735125538689875667307129262237123728082657485828359100719208190116",
  "10702811721859145441471328511968332847175733707711670171718794132331147396634",
  "6479667912792222539919362076122453947926362746906450079329453150607427372979",
  "15117544653571553820496948522381772148324367479772362833334593000535648316185",
  "6842203153996907264167856337497139692895299874139131328642472698663046726780",
  "12732823292801537626009139514048596316076834307941224506504666470961250728055",
  "6936272626871035740815028148058841877090860312517423346335878088297448888663",
  "17297554111853491139852678417579991271009602631577069694853813331124433680030",
  "16641596134749940573104316021365063031319260205559553673368334842484345864859",
  "7400481189785154329569470986896455371037813715804007747228648863919991399081",
  "2273205422216987330510475127669563545720586464429614439716564154166712854048",
  "15162538063742142685306302282127534305212832649282186184583465569986719234456",
  "5628039096440332922248578319648483863204530861778160259559031331287721255522",
  "16085392195894691829567913404182676871326863890140775376809129785155092531260",
  "14227467863135365427954093998621993651369686288941275436795622973781503444257",
  "18224457394066545825553407391290108485121649197258948320896164404518684305122",
  "274945154732293792784580363548970818611304339008964723447672490026510689427",
  "11050822248291117548220126630860474473945266276626263036056336623671308219529",
  "2119542016932434047340813757208803962484943912710204325088879681995922344971",
  "12785816057369026966653780180257549951796705239580629452502836335892168319323",
  "21173541916261241856759399100871812007456133106410614510471120852631068099516",
  "11577942954638343210900060284727023117770683208990392944353593515868915909901",
  "2697304359853044618034747155439832848369938919057817459705888969188597116542",
  "6738585425222954319225093151833094614662712016264640147878115800877680329705",
  "7067942633560026447957936924458950838518251033441157788856937924972041545014",
  "21548042884493272964274052579437018850440883181030136181134000550781076282423",
  "10838779223636844710645335712975798392915626095045840095741176074907415168715",
  "10236496836448287865349705858183851203762756237602833087348994822017827064829",
  "15981660532687691977136940735139882312747636896753754914783492582199849745581",
  "13250440384817203423084358176594475698529829604995470522951325153715192944587",
  "4617243114812655047789710870517033273520875727730400607722223675444716026088",
  "10361988322055837214187279299191881739550637323151107397162680396075104588231",
  "9701622308521892731710122067521468335957416147976152651343602120893327103949",
  "3602776898770587486112228802591730395882251510012481123733920534556996450700",
  "5185771632167842175420688289248671701844999422880633595238705497363933467414",
  "9424002014767378453450221390050429816267292419099798892849324227958224486938",
  "5450374277334462414781373007587366190814470401004087737299948620499413642865",
  "15675607648727982973311905609307558646667105168166222629840820263639930675359",
  "8965068171287562259954655413244294517087696542808249487871156408024986090662",
  "17021443059971145968540011704507872694300755919452073891801442063709199758812",
  "4440203187458513997758891731989685234400303518849393310203432591264069644943",
  "4744928147533406565956317280108404995775141146325949785298342109373680831335",
  "18430001131169244973512445887864871389604612440883956501948037495808035745843",
  "19937446907106130781827960958609823901831010618235977397461036830075408033625",
  "2252106677931089194927429964141312507007164287022375298221480940603082729484",
  "1199630099014839883016280512175901699351316487290000170897640882756061799945",
  "9998853309140233350445241095900334442210315193855183034674233357037270628717",
  "19470988024056480771458498349089620331416283912113380432269539574038942560088",
  "13195083664532757002563894728916950958279539118007064422450488678626689090676",
  "8471909022018083348864513894988065528480987968236957285676576796177131741809",
  "18120630091066349277353495852792123873527216945036754086050996957607254336564",
  "14412974639121910184348022878886202914743844480312682504741646378029920914232",
  "9999321235639860121651272810682076407267939439797816017512067797771661281246",
  "6388177910950886528734291796461057302029714669750311981784769242298784726520",
  "11323506440504789164942556375047057381569512695753739822540951494777965767684",
  "11807860443131297120998621641848413032456348151370324704205258188786494484925",
  "1442039355034440912191173895076188978467953490746789036173359240029461453509",
  "4667722819082744010301726066198330369809002488106211896188281820181245295021",
  "10317256218148435854823920800354634744806847922195152924789273959987711853191",
  "1400459036055778280433614127396916955280821382161280283194321047206775534537",
  "10500029709276736158710112192590374427150109733851706729455250542111971572723",
  "11839919065808897197855309997153408625539974913485095481723154936810327538887",
  "5188386797211844870490794278526315009975547781398701733055298892079940202928",
  "7001734617040830517423762961863204964134139606635345224822901785244206129771",
  "9087769248971799307903692004898911958405519863548982113370223435587570087069",
  "16174825517534310422741434826035963799882777539012074049492350896020949220071",
  "12320406755266594067573859226396775780481576540527669269340242078604686571195",
  "2272971105698842561083811642427612425077078486107787055118175746066706980749",
  "9033253230324915720826277139097753341230042190810929679316026300792062224482",
  "18483736385487394627906765839711976385508579613312831171709515860213860022174",
  "5951615263193905428149382989807801474941000997864928825888513643429775541027",
  "863822403146693172721791564469870056296444520661048452101590162160418123514",
  "16959813710515986075916460940384249465058632723095675497475715197592768366111",
  "1248373485806268956272602253144034804883015421330201929374487330509925758543",
  "19685979811021444495669240642516822973135207891490710485785055869105190982325",
  "8166818138825833606241568671839956499638167184990392272439386395695766714782",
  "8612376702883371167850994528819922455824475274521921346285881125388952562333",
  "17373967140019515074115561514702209198450453234149212025478134436488514090736",
  "1606074567030632558026603616754819398674433790210380523211153916293269647931",
  "10904576897159388900276928579804606034310415064952777583160233481579199598740",
  "17473452511525710001442318208958005155705165307915169074615066272166057590888",
  "17274409060000962185775047386771524927291773333222091495645986537957510476695",
  "10757330874712292238680212661335806099314220310994676989726861281257968611461",
  "9102839787508034922810583262882586250866065883187367167515179816710716183269",
  "7821395819237779757284225983374763798429231858284084959402505655221735664499",
  "12585803353634091977177666434136275143972604501442439280340171286788735881189",
  "3207937538994933729451815509586440842710025398534275518607274924901819736515",
  "5145139230590389833714748536291609662306119269235381355771729749312306018018",
  "21015826338641194393840645812109673221737753950375947484586661671431587603152",
  "1007093864962767467421632534255545611474463590627922852328183609156432172125",
  "6194117402779376652387504959005252525824861873551623866949986632035591366547",
  "1453942169197934251513194408155339765838449037054167948061749302560293596315",
  "8414255104873325329535842307379390535681735244993247692143117003638958441180",
  "8837268051827291561486376751455449800648579790265300358470474591449112855919",
  "11916452353090734278322719830657824648410405096471610527118457472723128127051",
  "1979379879870332832278890608987613870821991373860581932582681484224506314751",
  "9610548155634220211228757541644785733765700583906538247134018107651633912421",
  "2944709693417637791902225981127970456462160435453755577542415577072887740838",
  "11033078311721853825384548010384305953490784066988263091862174874986193365711",
  "5794076383048348019292768330545451604879930845194031655545105635941237002609",
  "18827430314445484214537360663047884762376439322347486554991035558849540109987",
  "21175774311415036080822748702869431926201233139665127847867836441286256742020",
  "95570593393738151091872535271908723303384342517414667084240783207186430917",
  "10334748295617954502038912753654796905728163086768538841896688912378345917251",
  "13353178642894172236908561222678206862335893383116737868592444808706504687489",
  "7310543004532851213958835223483831294762135546075270327809225785906261199471",
  "16380606283809053695814625169032054739880100423752760944972564920095819901288",
  "12332938299879057818995631406378920239309052197856283090202795834038215434331",
  "965374754364230418741640126995489552465494527332836864352766762953775303476",
  "1876701556947410984847052279107568890602722766911243213575431656359612022482",
  "4333037984833216972328917758738243069511086182739020067611451567898382812040",
  "20675448692339593814518659764470964431069269949372005458402809225210437164346",
  "4993772158853649809416829590615069257969296594029789063782315750211999785842",
  "8508642247177515962753295295805032396826497191369416954348099725131574737034",
  "7156418308080025921786232521414216107486411860992536633774914986526226307451",
  "18192876070398346841385051742738409739145430639827548101896755416815924453055",
  "7467778650058857311817514390884080594643234179696401255110166678982419237022",
  "3071470215436445306006758901493771485773755309766368295486448356869824508154",
  "13863403795713103609732487287324785669460792854200426013747030138532445292049",
  "16297847625584813755685775151664264084170612302040592387107876936098960486934",
  "8406872243780009490743604177200358425721764243127693201616041242552847341108",
  "19782477501548183156433970293685335579321713748007433636273073192729378462494",
  "2719346632260268644410992604979551009588755694352174187518661990647010096855",
  "4145158112884503650950987889859032562541740863888698081806073933491445068091",
  "20754957535424696087918781983134187120335671094026146403871784909663110413774",
  "10495143767303008011335084435102446349306632120278006830167754542163994986848",
  "6300202834828067168848829164879690390798759560780467707482584662470899889047",
  "18395145506625769903217216872573897478364575624894868875728578524995480210809",
  "890439880638461024649434665083008193867039537334634505592673110233791900996",
  "12797394105879211872627376610143341965855451392243780701199873448517658598776",
  "15277985920680782902198966753375370866126379432783799108153288624336671492034",
  "7345343534495045704314892482396183821987032894238102042809977413343002024070",
  "19911923111870010569720638371282903538748251446766147836419422874329748676774",
  "18876474557802768889093012195068202859443070967605837644980263778494164436895",
  "5434399432575826131222522671300608415603527576931766213509950962340763055369",
  "18331569471682363388470405281554837120289215516060653549396329951637109362277",
  "21023769826946011441879969970566706016861227796613702787536789223012897674940",
  "19779218415399366411096095902070732525758416247006278603641466205970626900573",
  "18328078924595659990080510657325277093650864501190704792947784606313406817129",
  "15085516139601698063520340327588059287465019181024727484655029635329202526890",
  "13922082462428021790633217802031638897346438474151708522878302911886158455289",
  "16176627526581687553600826489976430810236401753972766224225998374357502660241",
  "19813769045674253917449249066136417175052154268531276452756131613993878213762",
  "11327745698873703489493769440402012743914890494459058124531737523930681875255",
  "12640709285036202895255295144056234813510879604036141289446855981407650781539",
  "13484646089867384483172361512568980460216015581560517478469854410488524718614",
  "14078468310787573783039929309482615897691473666813712837560841910802698021802",
  "16488393930304323263909373080529612323298949068369813441591862676414117878668",
  "3293489239986364518741359479171378627916781626228392137972092913374303979038",
  "21210653809764461931230908171405651782684711405471183168333436327273746368884",
  "6362201593218641309313615360924763493095314339734957078648032372452871915332",
  "10211810454247896198475645200441882629088184791331928501649110629619187730662",
  "13667027407690165000624567146687676368956124928824041683592778502139317776371",
  "7185375961061670562033876499802254411898701012136454801663757188317896654248",
  "1171527012385678349570620379969594554577094449488275708922025960675844202713",
  "6683092842045312968787972216890338190736888569391873089997788021118842247612",
  "12155638297974992803867267531614696437123506052651075294906132450830007179076",
  "16369852652432890388423331185217052551120254016571224303000565384405369928464",
  "21589785598371691148425569811927799464173367893932462975035980800296204313860",
  "6149604910555867991345320111572779984476510355994264857693421955504945531177",
  "13314253089199302799990656391754846601596562359279066516516310994075283468760",
  "9162792348531699035235492888062211799055044300192930411820168282675201915210",
  "21098697246797559012946704157451386063403786152720184378699059283496865636394",
  "10773091933281977213849854921567390761671199480231339909130871800811735929750",
  "7001046328081868677235235085805048973348524585969302969787283748938058610204",
  "17418294591472763148013594600978393094884685975045554740436301098837102259278",
  "9584509213929905606863804759129676700021941877869076909765511545304704660613",
  "18713327005016253045220803098131295081099854841697354050253539956700486741296",
  "2105345431379880286013086814707436350508529163515430304632263619856810114243",
  "16849047692111160138750216318735535758444941395085889007292760176389069575459",
  "5025112016081779891387607043430981845447911317298749923509769688093332893261",
  "12946443087585181870573701838161488111398961778006678569621723243460226060278",
  "14896245373257841786077822284597722206665240961168554886264171658855635089132",
  "15137347759055107415224620522335414490640411034394718382041828265725722036766",
  "15346708306989101216289110003421787419767430779791073945945953904514819914835",
  "11976895647510661275013612347891008200487356977052174690743965647179981305671",
  "2715135650375187781074212132036495719168009680359180301246121656903219258912",
  "2222407407702481745386339227498469055359214425327136926483529257649461471311",
  "6608593567021608383357364934158745298879305718256082033076335751091531216929",
  "14377524376582216258455557380173258186245173875560800515605275958261374035942",
  "6698126978287137465265477763944590634470103927738182577075228997170970999453",
  "8197666859201161218847349660793238068513324119753483711594012100155349504646",
  "11405722072573503456052274065529732965423717453236870384520849713605150718057",
  "3543060126789560276385397038442484767613102483446728440902845927077281253637",
  "21574028855203449229995399686719148140873147284961493760243675831388512904475",
  "21651980533757044798679920664011836618808739272596397490422088550121903320638",
  "5337690702330411736489228255630974329146270102024967347985724226221345140867",
  "939078491999291494256176442174811645447748974448543855647059263503512903690",
  "9202769151902627828261828618356365792741858125002437227364789928921569953595",
  "18852163892987663685880539406695672882213734119015332167135077145623488184273",
  "19849850714780093063868562719514754535932548663600187413965790637272323067512",
  "9387465094653139255694514672803807512170216532900698658365380847588993126524",
  "19859845934389340286553136234827778135204367600108010178292155140679116920951",
  "6101022330678917181566363019801956761786434037420094866926431460507356894771",
  "14189513117620576594469149548666114779898081204182610916134461542994658307207",
  "10957605942209576367788826798578529899957744104946669441665514422594252636638",
  "6577819380407758179468988485163661014962350884777486437602984163243749287234",
  "21549679802405301065721849615324305908964966334917552731116930636243588658072",
  "127253854500724767985913547872094085918905315560131932170254761492915213363",
  "10251516094760004808493213094067858214348259020789593833038958404192724866312",
  "7808882699190342769834657517222227618187905063936360316381767874536129224801",
  "3542280303614050541354033883673967019418360635695315159453300545340363263967",
  "7245899755777892562071893962304457851726315519258089886411963795028816175837",
  "20586509656194434102319831999301221810346536335066409718606587616429164037402",
  "15394726915379917881284905252349750208033133560048507657474873255108537959646",
  "8562205439812964060309971138021461711373181614699091542276016946698704871406",
  "12123118543805928434373744010746151729194804896961702694873845192555880634978",
  "9264481634950138713092234124148962521481457137539680725491542043926953083930",
  "9764593330175585952518659786390546649443047857965904519760773873290762375830",
  "16098293265080494309196031531765501258432152456857969289360181020273605271554",
  "15404365225412449744460720719544638324103289425163920544279570216254638979389",
  "15991342321299738624095546976680727449422165928584765103874974057117222606281",
  "9358108552511135322356510112358035284506321728872709517415190504424113913367",
  "13070033618577120588147735268135449281746541909580319058763192832634385523259",
  "18490202706312067782284495964530967341650697783030880332162503465167778487770",
  "17385699295161405041078002703360760969790883719763061664689673382682713401382",
  "11400523976992952106683904522538347880631866151820923876752330243263994659008",
  "10063715851002020221188526345871224204156893003806383993265164251377498022927",
  "3430980272800266611192588018235662313354040134734623837324429377755043623194",
  "19513011029110037271979547030460817357207147003186431444365657779990756276802",
  "14680598639858927497843596908985293349356800723328078300305007297092689293833",
  "19347405294296343685048811812089394317539825061986934556989167828459822465818",
  "20990202301384688106960839032629930091587157006260580586946029307491126391469",
  "21468776582847045699638959006782671933320167583988803125117615521424995943149",
  "9558757803192863141734598354321721676032621490041581055705950345960214270683",
  "9833591971985641484912202337577212983744071443542431287042095233899770721019",
  "3141929347970364075158655454784872713389826662779100943220453977469952846928",
  "7564779494902828161230845360577407919718061423508782069544841287841421191880",
  "20098864100042829174861671751894719258304737924347152511746335977338896672959",
  "17729905301793476334898938992729686642745333471483549674653522828199716968482",
  "11562304410284073035714340974219217662329590211679163293089897144600224113799",
  "8391513373388531659260351658176939079762343268176611175556614641392054207872",
  "16995463648832291347918862307576611754166607523468010988279440185508272976640",
  "17775120337353667932336038146061710321558039767490732975650467588483031524666",
  "11435429431222031524946154099215244952059774568596249304191815669677314140460",
  "4560652508227332891214689363800271175588031881881619131644951488751755806058",
  "8026425437499551133569851808839453825274682595454330989016626098637387345559",
  "2289263857855330737804377089673568563912917782131525834444514043045307706870",
  "5930604130743623141032222128852699392530589941178040720466904064683615113712",
  "2693341098871098763427694081292967647900639033880251916242748580441218235168",
  "14389375631082037942639409460423533476757942887599745242838195284450666512374",
  "4947749051040364824843583207937211075893207801582359412512672141180714205358",
  "11900727146586564870337995546567756856904234785519259501884436784873892741689",
  "16131977317891667458179774626448457826538288457596032231091326180794766932560",
  "9296940016942124278328750485143550898783947725161226923686909376025013601400",
  "21131773772385732554871359798908140336611101882005583055328768405188268610065",
  "641132770057309341049941866193015753063865929569037994172246695741545796429",
  "769352845798631493968734080730613335810565286518596671695091150175224153216",
  "15585981667454868674867663319491157109383520135340946080349500819021492912273",
  "14301851277290339889561875632410394300092617935912478920700767229435589644815",
  "12469779484750930573779129970214725303989161908203613297899866679624002731353",
  "1932058917956973991616474930145376377001547092950223645994289621605187629858",
  "15960745069596139385583619901801509872523769269441819099563458008123010283794",
  "5464040301698302607922919942453266989426646092505391892173605321386844350771",
  "21404201539584338737402133446997294365680099415203762388610285636816119573158",
  "11201083436069064780937043803138655927766355085516129872709395596867141513843",
  "3071476389702835174554434454737829750203287466994581382170206710697084773406",
  "12535423679257199561022002405690706861172720127075980967891438842532868065706",
  "8077160989209064223588873694192300973604022704749050921882314684920795871817",
  "21031087007170820768718878235921591129431463224078489051260732394768163607293",
  "12168492827089154037349950533176758211070467498703356271166461838592210260215",
  "11332253496155165209012379887573512305289438926838211678135648869437084652694",
  "11576091780539624467308078471192772602769555713341782365170497972493334058704",
  "1953963550216776024945039867028005443578515117794026716337198306891163423034",
  "17876734746128825287733573971916576823039994801744634006148189906173475373239",
  "6072372415540500033634640643805337696694610654061192329435491050546217547386",
  "15907005370165395011509683002872290579525337727691847605323776256481682150124",
  "886530328285933106453667248788183524579840866009686781307373874891689103711",
  "7493396704363643923052930313474521532396865791840832954133813329867714248769",
  "15663013339004256543122248584506632878437208726157629819516443899553163710756",
  "3718421930770400798755439913138574036402370548803368318638401413394501779885",
  "5502128160181110968718949770047853799558107144541022868027252077227508654680",
  "11875488562959538085419010754821289692146967133062855165579357477872825447117",
  "16501792113437411622162936207587090888009229147534804082029052486714294435308",
  "2046514160503721028263363161713248384612510015822529489311726605545199582674",
  "6037711780743714270732171562543784319865608027210326595966657793053795002829",
  "2883716502875143665910343245747625373358371975791034960816394318902844683210",
  "21376523100351166907116187888396836336771593231527356006236424371063984673716",
  "17457798082743411089361032723298681631151692770672793836776855233436667153775",
  "20354901212027853417469178291070644567255757566250731137101415617898237728370",
  "2190700376813271665689895055922715501370795545765777321916898456560930382885",
  "10424966933842750792439850588923128512624752728970266906102708758535057774385",
  "1411516493954809702054781810584016983640649626159780734195445146417261437969",
  "2180300399135134240778069149783359521895445642350853369796453533597540639314",
  "3596406311824034053144105426847798565993826462002610655195401620642683295343",
  "13871907246893207260838059770957691401741234447321820986050083159728830773110",
  "4692536692217319465412223797315885405855641590969538765397637107839090153193",
  "21028994038301899357973594312986278061180303913109546179564136907153817005554",
  "8530711018398794692101934317279276192794969683396146051584065361552657133245",
  "19995355216738911164632970338463760805457846779424906584749228256661717897808",
  "9314534203010235504609709351859685950567966273873567909606724367506811090942",
  "477581491997671789422885866658902077059203962920437324227758908214753405273",
  "3227128285388456002819372402516127584381014633405565491357294452866088456444",
  "13216233497646463606689538227504750050594304257436858707219316941285734998984",
  "14033400456787900397152106754237440165262714052399932990231619265946685571655",
  "2926418736843690608333871482392524540027490789596815541621792843109117167111",
  "9443520268141484781566446416436798124840806281890039130370303436761853679638",
  "6405531916494619452088493084290438347710461645616147539792579057611806176897",
  "6523604059498893188737930489323214961099370566865248125436589428952914743891",
  "12681384928110858699155437776943422195066881875955831293035226792838489718277",
  "11626794848016923675069636563074329241868554627180464126826928311670543915122",
  "11140615095251732283404606293062987986968224841905482261762343159897617228209",
  "13772484371948864102498120587356119943518301018103718059439456565931581866010",
  "3681931224511456642860856201714783765760757582417021818914096301599418488496",
  "14179233258329487413685929821720149919392035914013416715397226783654064093621",
  "4173749375551214066068910648174092537167090956853417097296964747726057456040",
  "16626596767702179911542083860412501659662955432776445072707414687762591579018",
  "3070662321076350397322200648532726860933964705900430769234956731819436553577",
  "19094257618790402536064592362342763002430982701951848828342048735370467523423",
  "5829609929501736538553598915572444694213159821271106328711534233715315897686",
  "5165586865994724513460226365750402115117425561432009892831007061845847207643",
  "19319905618622940074908159796458644342563000160622325885648399533347422599260",
  "18228734375052430732755772288709657929290394743561724888618662233075828142672",
  "4572019750966290157974498254232990916691643564752058396870076228926714075199",
  "21546843803352829082207834585064443820573455933033994434650639950671694815302",
  "20244286834706365618887644561108806220036974676875991380824043881785602137931",
  "5272337943197164096371598913638928889215424144379137307438754552582683716664",
  "9215962771962666540159598047901616528699753127805982507515144399213569373583",
  "4840730054003463484124652827745283107566931846303108727242503359493039960787",
  "13051672863043650515220869646224062633720971267786932051601677883941415186262",
  "1550010814326172020933583950616655857176778972978547409350674710794974429965",
  "11879574678601763403417146288988216711722224660177967330647281607124890634422",
  "7003652890616662019172123003285764095294473566476565617367784389454226403264",
  "13671142682533810968683761172645273956163376705869302276197053572158744916870",
  "21577805068439767857179910183451240700490718245031235821220109494855710706218",
  "12749274580590819024198686926609431323215114536455165906686660612795553764008",
  "6082140724958802335749004007590028546647487509020537482130188134530215353331",
  "2178499661651392760248993520070473076283097864628791490293317518785144313281",
  "11994660565739223250985445371289001480711588762168807420586280835146678560202",
  "16616477961827403092974505598162697034075114528962354246056116405295131459937",
  "10152577042404258817673429385515111743864921682824911567897899411515123565181",
  "7665119426613865243296812947541024040464969864567798215570033806731202670791",
  "15914724652714720328072899312849449199491146715358734593300180141057121506117",
  "21476540328214068133093434576072900732803470367366903261801593747792363108833",
  "5434352356797285183877562319094462795509515686384104316083076639877689830034",
  "8054430868495717610868459169243154904762423666311007860963545443545248388846",
  "16561115783614410777649114918821573349261563747558156767167734797964971021892",
  "487717488628132705406552625498017923010428857039504200291297913706217473878",
  "21503844492299338000013884542895061294259147850076298570096788596581566994787",
  "3680259933167116157924927075048379998680067015696585671475357854621886683991",
  "7427044834966335605696942146347846643695622015252211075575753539086653491051",
  "19141432873812456404898744702963730080805400139999502341256071995417510457072",
  "15255567195008880671394830436902538325056426296038979398543051917624299888183",
  "15228790085370487480766845898685401662858270565148579450769662180505244684876",
  "1377992783586369554022936264646302441933583584484260022996917007438788190434",
  "21776244814439646352247485384463480587714937619978359648621621470675264507049",
  "6555196166456473168540121857519407731359467506281722016809842831098774662200",
  "8325353894546605346524527578938485442565794787613640042210173133579824131211",
  "4956917008653153688255935434628949947037637681969699068678908616481717088107",
  "6957218953543477165434438085637311793689069567813833051748901105678404375382",
  "10154572569120996466816897001616419547727333505342448411189468237801002225051",
  "19437279119874588071858025192198091231832811266373862698642217783824336786512",
  "10038397766511960104856064871054506352489441479583218555954774940345358585596",
  "18836719077698622611880224359093598956037444803487022362326264552704495521888",
  "15904343746930532592157723507553660763478539619151938539565674678641927287013",
  "1119118880825308535991914922757152320264884733700699655369620913639568050612",
  "15866407115995411314391559240132146976241859101999632960701608076888899938885",
  "10634185866026209331079658308032499114736436483948983443785787959909228258382",
  "14397918214685496713588654490945411196810121776999708992208374828117696060536",
  "17944341845345068225593751607080415437684891562987726411290662960706366473916",
  "18580877435315771639593542757941819638047912881664786355144078211298706900608",
  "3522087337423623288486942684283496931781150085415599619314712304220976589281",
  "13592731819073826698161151483233551854981941701073903479288964836715316128838",
  "4021979048636922841762389372665233635078720758927504474676809624596566141302",
  "14662485178482813174512632075962824742569571280775973412212492019189188757274",
  "5501504139622947379006216639988438142048362541093101317395762634241100577233",
  "18901813662387439728182626486505136420844346946421398889399612522782066213143",
  "16286157299771446222419571983757639241126340427095435107196513918890830722184",
  "2332909108352851323150917709627873899327096947098598514820575760414267687587",
  "10865448805612169655503321710347651223133140713606669767777602725101251109527",
  "16755475774874682252319506259412301156763116314762932270545183181627494177212",
  "61193989831822665458724729074204032047147076911822417181642809506759120004",
  "13893894843231247892956724005043712739523219648253726294468014168658802481624",
  "6995402381747738637766091317473808683750299933878459732972821650594752914683",
  "6324875317815564768341243130447187088278810838514208808073977288385787139342",
  "15289613353163629056557104162589942110789570803429539886303142264598340184835",
  "4718945951269234384561922440367196676344649831657794629531721456614787119359",
  "16457370907306711159404381489857128155202292158746225190003437505240502158533",
  "2152966162990168420406197446202138692291332541798866189179673147977859000422",
  "13402169065456854182401777629717445003867167718152102426739508904334241534991",
  "16947802358583449497097696814492413200707812409593481395935521301599015983840",
  "9159651115531804763031366381396127897210444108254013195166948727617372071003",
  "8851432397006734957641035020865660320535485527338773968741840660034916586824",
  "714022350188437393629816166917744283848739234077403073591881522235783915905",
  "87446754877073282690387486775289090273802067813825595165398504339935954397",
  "2879159783597044182103247458906590785047759110641179283668926607542436726292",
  "6618323609663575033261274432630939488726725277491213583716746900821194199969",
  "14176485137126543503430140234366414680173070951026547235351983922187221635685",
  "9086699166842797470019606333596106922344159675104916780600411595809823744994",
  "11533428495719091817870953125080078831025965965934531438814147397121913391416",
  "3239032672235677511890792928808917112267722941852201154761531470817622189445",
  "20444602088836242259170174462650661817930626512887235536972678728127223246028",
  "3495157510735593120634923124120757670373901288039092506177457505773882891352",
  "3378877499323584839479652202241239416018272840618703721907877389350309009819",
  "21246982447742813372012489309022534489393706909510509522280465059603910993287",
  "18089890637776736809176861296817086212660540477537639205061421932840115072899",
  "10887207949534261279650538713801984262217992005915740683060813725986305083835",
  "5445531541782999225383034462518265899968229218470052421694512333836415732367",
  "4063009096443566076324048197483592231393558478909353198537809801971585551405",
  "4383884754039623857119299693018428640363061209467667175383494951904955135159",
  "11736707667396981794462235921208640110111016152308990128255370519999545092297",
  "111569161823005400488842053415715866162849965169541737154387502992968793469",
  "8940559532987405473327315550496945412314180657274993163858026797718658007644",
  "18332633952170608193753927510809291345112421754047966559531508157491838585820",
  "21878534831051782025557536027591237747112532266308217614272178527148374831134",
  "5706140900358414405680765635490548636898712403810847919298721406963058260460",
  "8524932226461441332016949770735374917014088510248328903325631607001531195049",
  "16418595469722424920650202689805092844878042571882238901754471359515854298833",
  "7366999567613794645294180298811530457487826253797689064056885686099266382895",
  "15520747524403331862579001146376143411315278201185224508478071862420832423947",
  "15268480631622953821696846212091530343401242769093006453981968614662126097262",
  "6567304427348475274073083753980499556798348189308253472900718303763779122461",
  "6611289892339182743535044632874462533348309769928873995599402652249999373832",
  "12859205426165976237303536815043137927233974889920575799054782572474521072642",
  "19150129432568233275881703102016290817913092817431447491436206904751968714328",
  "10917877650965001113709754432517361192030949201026415494391290828496868159396",
  "13251280168584162869982776248057527762189070632877030809560343987362987010645",
  "13278941685659311420068059443143663984828184772348475480059131650829501119262",
  "20629407267334673323783951512610325020479898538412084559752512766698535233039",
  "8020517084630895363143527257173289151039128134612272447001964683732742663628",
  "12134091141619471459086637827189714979617126972364542605935804069328483217198",
  "19953151344461643319443600797945420708689031817499496099146375672146250436656",
  "11445741714721913907262185019590694382615685587956357903656009848604040346283",
  "10911297247760995886727940577829046425253122101790921385030377979471836584714",
  "11347396645496892175032206632404487876610413398632368279001327783309789162038",
  "3170551756190917489007260231849234251254033947476075675543618130957735329549",
  "14179568703817482788332109779367369381995725896581773610179449682582715081634",
  "11651976303649862836815683624227234061890059162038828531141479403948057851406",
  "19867012106776428415540998532893709973585977015381192366072833584199856358403",
  "5332000689136228515053715328376313408409749056499304815970017645622306700640",
  "2575824808006643932998499297588262443398734723216258164975865653607710669545",
  "14135229996645033965567370536929384327414270940789475648199292287556004871461",
  "14338034903252248341959754810058975079824630030584978944643985246888925775582",
  "9269532210499807133308357979240675633171951213531071192962212242275694399170",
  "984053709576481196602490802921306076113634126113792793892725732165924984962",
  "10685388409398438830212066199005180402515529680744307265815241776383991991407",
  "3489623808066287076348008590330110915743288823400013430464502150179133937699",
  "6373440854231102008879556309358895304188946002898306168087223545507662332737",
  "21582409103566147580057931826446112993063638928972155886050474264147769261180",
  "3122666983523389820097906974742402956280568728910370988971391726602692475259",
  "2508132515253853544887046319581702187552198939305732871226265315317466771207",
  "10998316395799921980993817201415623750455721078750377627697001822045443871239",
  "19502052041218674913441286121286113034472095954695278233280656784397262345390",
  "10055562138310882638345672312073678778909369693815739299087887499488054357669",
  "10323048216785380464549655165315111813827765068447430508585300128886612903708",
  "8439765458963207763649370862771496493994922121535298794718822071895648547804",
  "3884971427096618799719495065397680078108421798525779211057961122090465400170",
  "21832848722834004100760388937646050961438918714221768290922036112963409811423",
  "4472661320524899227156457268043078319470554430370070974867884561114502070063",
  "18639797720298830817977351668395801519973962917964103728449632158234460937398",
  "18564877834823877234026659266131447546726284342125500059125604493285735796601",
  "320743910065197465945216618161942583924985573336385929715658811821826137438",
  "11995762882325063068181623023350262447858869066461394429392460923428561425315",
  "10665021385720538527638815801279058011026985414901669430983441583068457275748",
  "2644050738870449450136667652555580018692455057800259973945019357519705191394",
  "12820204950311798724474743249208694803263962215668288019090096515119482698131",
  "11002159849560816932437764663416150433198189882584929031222811074154993659988",
  "13514040713382943378559370183612737808409412604038640789022561943441299704613",
  "5478413244939971353848900227350772644964533417261008063730480866581428198687",
  "12071628091431972087634281054365492501688228777502227877637356344056037824626",
  "10513578770923313499530706739206907290019696987075436458330807033712587764220",
  "5245049890854607919287469633085449162408984746894564987115587173688416991535",
  "18230628366944154476881905386625305622769308916185703738744287413906492420085",
  "19315504221152322068005325949164756564153641364431368043198524530493287310367",
  "10668699480520950822282475126083030710599468957850286826725335618236386145642",
  "4240771703432420477867089362609486522188265598287991084105929745622032307468",
  "19374556316772145328900064410251132372480570581067296956658600398587590152638",
  "6331886918119739352728747741932532176066452817068192776638317531406317030332",
  "7644549092461061697102117687303832983340750860743909353079581835981353289236",
  "8047658707341581563706891830678322256707860254708967492703279630763682584344",
  "5596755349947230500160684297068049588827867097134340645651787214314511800920",
  "6186218802727905298734970081043248667835147158974571261538243849217528232950",
  "15168280228493860635511348478369852867388089170806664665867860437268567039755",
  "11031057137116650027382071714392558072655955152198254712365937521424157205739",
  "9703741061848716261780845022487604104086547532774144080660339741196430912755",
  "12322899969663328858407100141653998795613655471255384936921824268083448945549",
  "4535081244640259278952848604345889096923681866511918859085062411669814019586",
  "1592744469440824257909447627464196451693950352683324305410836703961061592174",
  "8837363813311281247163501806111829821929172110244766992311848883076017127614",
  "20982007979303537836752007430733705114481358455726229845114154048339750575572",
  "12489189366856206097121822655152595590518626662479933223118584916010481379099",
  "4957433074418254656887660496900634696685892782995931428780403243766252428822",
  "13149039623191804212985737617676621600592674690816678580690770068954464512146",
  "12729815955108840923874443592236377636368635068381601216453307718889593283678",
  "15956040732354109116812658911776934654980467249613057742775783710555408016207",
  "14084560810947012324026755667469788645227281095868787116993368010988614669045",
  "18944287060994947788050748986293501111378265389955300279204207750091350046718",
  "21528032024832326773874508097070837020590780678625353459729350068255335584417",
  "19138544314354931746346271120755419092197289451886547127044589339344296111405",
  "5820567538036461138176620305240701159167188405403033071195020115210717389787",
  "3348851698727882670865233596534813153407512520330529942284026081771755795515",
  "17143627378025668856148924167382139299418027863283244207055915247632824627066",
  "17526878276614369428906353603973284193394977721237059913102828586442271930731",
  "3973653154236046057364094839846694863001617843449236568156555268988332727578",
  "20449599556696637543400488067496771894718890842396221547624863631974392481374",
  "13632410912627854083503802730772921185082922783874289436427512160782809055884",
  "3130631587969626012201084976789337288724996104106497012145047292781084156895",
  "10633728983163396634150061401856766106257410612565596666132575241287018926340",
  "16239057755509346220265700702461508611721695550182370523393256781440937720087",
  "2410392266889015280136511806181168914730294648055761279356628276487690390715",
  "7868921354300720400150493938138298879749231352123006487086511678511284625966",
  "16127583557627485752085353003966983232209198583350317972204867071967879816269",
  "3984246010369885036703201889365798203474099180413161417267169011341734601106",
  "896943136191464472117982936884013886090323246997775579724064143106775543391",
  "297616103045344008004039212240906199205175855370559380505134124074350647697",
  "15860954568598552494667503388656335226994665569822584085199006684777500976669",
  "2713775743968059398413375748023292486147843783095327133121213810963575891568",
  "6154312491327364495280643968166702281626441797132347433831147768392009222522",
  "21629629687263864529183399746355470653203364143856769032343957605440810973788",
  "2115469771504262414611311129703703714890175091754798784688276091994959079569",
  "5148119544516713856893098243301441419321046215602408895157341866468813933338",
  "3257015475607822741878836901981058603349472341947955043704447241336767871119",
  "4979388458040491965175471252838006671036143319209917356958254191457092705840",
  "16323731288316523094094961009896305694656644156617048559031024546517294666034",
  "6911870462808258446970649500325719390526938620464084055742547119590636110897",
  "1460471706444531434847657223754338750625764348550305697821051745592168594359",
  "11096727167622406585787061386293900686568364646983246312475947671981266505942",
  "9184630019411004658572901024508093303096101852476752807696242244632141383602",
  "20908399120212896748558063614042022471997298732696440980313436744895498536392",
  "17555679314229057944618069915491301476018212457990710090278161640401093790059",
  "4447096496386063911927419740779556062278307247065013872437671842204403665329",
  "4354928002177589163632407421842528384753425926892399083846358322616774977485",
  "14488727003752127802562956185603549742073974363338606024925599814443218566987",
  "17143729207632039941184602481192241470121159254993324609831256340678698344881",
  "17789848963509806298114887490592660225353848409440484760135852294455388536957",
  "2987328532263129226614469362215988131593706768392131112502138116773264079963",
  "20685858623638535525137623286501917165082569319144882140383590667922075609140",
  "3188090365855213368146590693050613666247303302835345416697480344750059760863",
  "13887592031182098642491232364756704289418912889392477680770991117402395846938",
  "17412145991500333836544691588797599223261873004021747964049917283736907305164",
  "1991779143777568755053183773630634068860599800019944544874087312498345582231",
  "19283598925541339066370211898085099742496448507012831680168280420066356831822",
  "4160996826572794036938363140032043134421235730172678047455533064657967172055",
  "14263655790936487205888901553431301681187202760959131521865213552931986629999",
  "16025205629353877386940869858414071196950746342739937956667073274195031749798",
  "1136216719888473023129458807947061430762598356271156270003266513473201831195",
  "11055318924022489037183041389054795348835858502394531396354131934514458198837",
  "6312361948990386420682911982147161157767735345888972162384355883398594498135",
  "6572196081790510182510485375599920867009573298365568227049500431163567408905",
  "2866320051877238887968701469670547909737508588510715486031535016988558945939",
  "17532155517794036887613573523783940854070766850882462822332927222735918842293",
  "6414146175190311870463047912238725452796872345814942006549501523335607898629",
  "12453381691574528248915196322516306507215738492650501706324031188704220884947",
  "220349083731750782351085789007909304261723967308065340657727731234777919668",
  "21345283583080875633249399402128958641864770095860179762242231765337694591060",
  "19815180212652982299747439743987882957198035701690606150511954834314384341482",
  "19301758870534640285208945290855120031658186360924864095272853452864560628744",
  "11620147800104680430947103805509496731461892069638945537027066183392701766984",
  "2691314923127494517674768950195614972182320418296111602546001194022009861757",
  "1255116746329285533732684702356024155245741540055024404451117525283553245467",
  "7209114384532871096897308601244599791812145672169135895865168461077387317638",
  "9779153205337190078407074514404141109166374467628852156474893034404141032273",
  "15950803655149926505251561115216398426393168464358868073479290501700072387186",
  "4027617773376550245295617944434350798005767230827734447445688643444249414719",
  "2179314331915272369689219397932419012157794844003422024934843910257793079736",
  "12365917394917817195842349426867522641588519643400634307748800616078065785631",
  "3022176748097907473457614801296387487046365092379321876891107871594556132965",
  "3173948144282410737554993967187521394142681598369761439195472853685477303101",
  "2539870870675625206467211473080330787157911299377930990858215805531374068062",
  "10840429005246385207704337495038695510855573812708684206137528355018457941234",
  "11770438732492362022891274258908477128134281493215624506243579580948649385731",
  "20562924953018613789025312009237534756100020175388459123009568808197164967014",
  "7095637990090952421742785628595133458681023864989793427164186502023771898475",
  "19257244801644927882703812034008016350349013016629634084365180072410757896601",
  "1774070601680163722561767307950370854941915979936435619481599832237582074968",
  "6895536696064139479704567467649834791050002273529084341563703690154457134001",
  "18438113175427098505120357418433419831604415319231993244235471294842810276578",
  "9266266114255345939297764767117462735363420184433976991691717916628576780679",
  "5272452272477158694296168377750138807207605785497839216457352190200962895580",
  "13208827695254869550928072954827567439981704639274396297472290977074661568487",
  "6346639038811600256523051944483636758883301023234393945373672901520852325832",
  "3207552350395372097158158022514194547546766455737935929524262014783600967896",
  "13053303603204996122404933979339474602951395884003103290382007526580240758898",
  "18378037259801379096861628116298856163071380617576064993028633741198488810645",
  "7658862446806316428008900798849510368066990525785358574504016944484388002890",
  "3927958882230154107744961397469844099636722588640019900225203108026332791342",
  "6245202340044977018954728427570480219189489233118710085315627941691994850589",
  "21032929325006003518268725535276433864607223443783896409491196180674248973386",
  "21207706841174821616535492550249470628025034969031040427777701876709411019933",
  "441059746153454892431922189643044367104842177551878412587488296365746415348",
  "16018630456810953287652802894927249378309997876890985018435903359829274871937",
  "10463190995966969226767942592478450231886993560217803678084459403923603081131",
  "11685759578322848175791947494115396190069081526943279628306807438763782671070",
  "1007221103967451901206160652761192758909502492994292184917976689804731882941",
  "5010539814314917624605435479051113813386824782043246851798682581606474434982",
  "7336060339953422805006075141445633521257000357260542304101362925065277522346",
  "15419221093336944244581111586349308178764606091381385074041013646924875561400",
  "13464253296820678366511142346240874701602075503402751882869554081254529603110",
  "21407795093572085869917899185605211845472170102055988315070527362911402772627",
  "6360192174067453759754818793335940226908850947526862598888218615698256156798",
  "21181556482192036951844335266536629855961244512865381527650644417418880183108",
  "15435476039491648313603829309328608290370310418391927771468989155667861791350",
  "19492781184093053845945235834242635706737029720481072545225772355159066558381",
  "1996515170801628413539718542940532461550884506528600766807477549729617739970",
  "1643362652072448008997752992472144984686488483938644099358729125414613832211",
  "13306933831963899673668370175133880468646347503779856868453131885050333917706",
  "10835458250271183252722883300662406959549140656116816899878471196232660231196",
  "11083149362884293856320213949171929908859876791477211761086249668983179057597",
  "3225108336738967854456679506479596041757761964347562515046462050669928986674",
  "4419010219381198203604543708224708629258194400678983015490676482798386519707",
  "3127529784658264511095688918655290099990983690187543927812167531145195677070",
  "16735888766871679877336583557313482776605459333887547677554816978353144775901",
  "5016551631515248081915895370062571975465434771320693639572698175990190773471",
  "13288519128455717595163362259062761122331642732957078852236651235646727689802",
  "13659903003424597367757656351942283943478521908492982426111550324060496124741",
  "4513491637702239570277387838835900071945290767797441302162100876041467870171",
  "21053352265598136804665534189161046791994835643841250420489449204084814463131",
  "6124492185682001980346930210014948386035365349993635946072510023723568284180",
  "19719400241680599818494139850948436866043646643706550241303700661876873400485",
  "9119876149153034905111069646794563776448197431337675460010607031437453055825",
  "1266530445963801324884195874924687539661822968655237228835657911727414976510",
  "19188026790181487134065846148977191478780030494593729374960086373310704876968",
  "7318348085020830778056648058700473379821472685002054512821259806274554778613",
  "10817090288759594706805425766608191165377362504454015291721601606606401157543",
  "5646214304675676503873596469603330328192342260056161976954354588645712552732",
  "960145646338256937968598076229634827517875255493397038574911600062715383977",
  "16861559247884971663493414078241330454861569524477150644911847215707443985659",
  "21723451904010297130887322011172962617734632018462314380970866912956804908553",
  "14210729989070532874462873681238842527353712775085972201210809534902814299892",
  "1768918288903561668997946354088956901601486805437661835206636591340172006076",
  "8918778457083121531478185182010283190828016580900592075799825328496588248501",
  "7894427009516977092739030650485239067268904409842798230480311500788318798972",
  "10934462631779261014651485011430497980126022609933697726872361088702299790526",
  "9417518980627816338344263537513504988101828061814761956592040725589360128797",
  "4704970951878318891321305325552977025976563039581466329050433308900509290273",
  "2895894831957374061649184039268509562363749967444279324951780332220233345721",
  "17535965827476697713259369873913923940248992455967676126864352232429160777552",
  "11628865721989884227299818053663855979131018729131408560221410311651371588702",
  "3203543784833926738592043573723917673457974730244359389653444146353586658037",
  "19740070613248546707261526185668096069752867452057084132552882262678298751092",
  "3811263625626965638489408214386724620080854086880407025024805519292760685103",
  "11558071106477489026614025887750951475416917981158705144265127214178019200914",
  "9775135165112688186724390151771339594927388557856671856125227444362714315817",
  "5069729875223055775225821647116738251953950360358818350620501472287221486749",
  "7686254439744691713096246884836737057964943426406511896907463800645270419630",
  "17835768064354582468791733711302496469593460816599244380081794750765088723764",
  "18979049001546010024104678061609844974123001189940414483511874569840454345409",
  "16771770887495802938811547397978383369149359186760084532214957570988422629381",
  "12230096555763004084112506085242772313112905071905008562576380688436247420061",
  "1579882943096861965582976532517801580896080806033357366455064405582513612940",
  "12309649220892032667253466062584057079516625156028220968761968970890654693205",
  "951012465495979884585226563764446934999951292718026341954584629015590577075",
  "16684354188947594044808961300626290746911764833493302430366102664760838711492",
  "7041580139030663877818255395731979480187980207960186574095697194613650525457",
  "6419339593679131102107571619674478760758654284089712629543044548001247558748",
  "13024317500342075148510900958452206723945255656249106744118725952722485420869",
  "13554527592506006981366392477604783070143626708240698063095914494784982068584",
  "13671198785294492130290612253084228422055195493748759411867498589381070740125",
  "19584641669802055467992106599516038350690383576575868488379435745880546946473",
  "11683097949045480376422046315784684570622397726904353716930196367608086116876",
  "3588289363551930577115000147155875387370199256807813284258616325236813761783",
  "10490627242511635167651910212946248073629025041783124928214564814761043067348",
  "6112106387474837589861998929197200272878041764826428598101050587442291739717",
  "19233389515529338929208373125356892288035846095066193830398812160626966769834",
  "3503856504781158784106165593106740372823821080888189776682956163138126329311",
  "4228715898395779556016176510714254780585295851916308454375635434729196928565",
  "3808604421779543720930303860194685609337976215618942539967402412695490237464",
  "4507154624469496434984908022256417455363141586349056131713400217789977421128",
  "21853312912515752016672290615414693044172020441569636188751957789684446805616",
  "5978808790275325768706924849423154446168198712462346612551007566178418316378",
  "20909095087337029858509664232410160901816769462446211827966115665998270933812",
  "8941411248134972827296349653219132808292032822923410546271870090897219218335",
  "2341983095732714842942457573788073796992744982399912401755807047198387576483",
  "5341716116095605157717136431988432840411944906353051994335637512126893050778",
  "13956422376172265174848395718687444727472870019827706331381631124545031947534",
  "10554538313891698684101757581594182581239226005512981440504539577357780542933",
  "17530979907580263590755816530691730870417080990223418982302770268152849848263",
  "14041907570232290251987991385617178944602044964642784181267750554204334558426",
  "6712230814495481579135034568529496040998995348947826188524672919535962196868",
  "5392479509613737474413808360847537397197226340726796214822834303394068426109",
  "4942966927085653779737820756242449366135593830468411034787489912776723743585",
  "14845926730494644423053320034189712181310198073107068729313434806444174363402",
  "14060787942724848787640876027178172301466674647161817086259692710850331421062",
  "520606355306493039111468792651252844148083602458066039310653919181999336423",
  "8613696089260568076690566911047451868959866513119872775483905493959188383791",
  "17133931513027625000695575301065082915226307285932760102095110177975437419780",
  "20325073253906273609076496816873093963750502321473466668062039697454872649296",
  "1397860909243810355223765579217054360857669912586736563750161108938531722223",
  "17462385572694048533111244748970488447392077601708736905341458765181122212291",
  "3968707673367441867983186277239534523927611191200698859985311188997624389947",
  "19988529753454520964617763730793636212864328274845176756658475019366963658546",
  "2742807066562411004230586587504691726354303922661226981865466778438227935708",
  "20876060367687755365265670751083123025386691664013653652662178043095969445743",
  "16825132264029530765689079032925955856760058734966757500363567748277711499195",
  "11597706367018326360201616370046446891906279463012468446968263304234321766724",
  "8231004148352126684939943915991286117643310045475990074297303674761915422269",
  "5851189615596406303081343265376010671519499750320930971732396779658216890278",
  "14339110776735978056030862352696014435098158169488599057090888926027576206391",
  "5188515957682736499101180318570027106228524540945005067499349126964122410205",
  "5239254456349400638046327561609188272164173420834782764416770762718598646382",
  "21659887466794595681969940645789953773372062716250642967524475359039671198761",
  "11442922364589761392312659833549075053917421061530474958953177375634628143274",
  "10849788457671881751816823221990418648585045876426706027282125192694892874614",
  "7454843554693384363807523649806469125394576391764121674203403919449878060796",
  "21260388553144797264710806986160537536485593517770241806669357701999123319179",
  "19133867070696412119975867872005885851073137361477369057985949636358114864011",
  "9001335821920504077040358780414897244546229291098298121965350769381470918735",
  "14240925796457564719242757728761349570426899120713534774698993656499210100717",
  "18079056322712131526500474900918707325705009031871845201525552652305040529932",
  "9596250573698379264807091694292802840408341741672094671735905535262797884586",
  "7243670748402228707346623823296879665742773543433892105846097918763493648301",
  "15379383426735098184042162357746255515002662906474951074317669306267861647904",
  "9402820678297116658675827293738751344350071198089616246411189771036929924042",
  "6743849616065883111467742239920594853303685650233166391719107072531363647985",
  "14860757329409524111552087145146650131475887996542081780872871008813993812058",
  "6918168371626618617563076197528129846222489050743405153313431188775700622996",
  "9044406387754659775795591222215791799454501780486641373925133565284086523659",
  "21864226870153194454784312127811610282819544389809642095597739829390915458277",
  "21705555798830861042523634942573014426835317917390167027032169134616596938260",
  "9267060008254657094617175924143872389964623472320281393341854873393246831657",
  "3188539387962959841396618696810214410113466210632657032957010428295766088785",
  "1575599130035186973798633186289521263663249269945722288735448007018496312054",
  "1266976889081875599183375962793503086463268751178409422425992017407909565610",
  "13075343477433686509465524275340624130831489112464158267003915056946964257749",
  "18857227792600767889430024517782699389083792146328020336107811720938636154932",
  "17910517920345024682686928031634265685615594493553529707635727169595016780591",
  "13490471904116092282051840573501511181802780361363608605536034805917904494578",
  "20162192737902665133170283425082980112610518675336037643923609750970551215008",
  "13075154013286391379353558492822561960795102336489177521174494653622829672597",
  "3789835065885306157618201835202146730555802515026159016262316823424202903464",
  "16949521981437375863523206830859580964282514491346538246919101083516623710978",
  "2445509126724404464561675852749811769982828011566472666452331728329404359674",
  "19402387883782827752199421552732806122427212956035081085529167538190515770245",
  "14126037749627191995646381234714939720724581030169135521014437658432211229751",
  "20599078426323651045433794257248082504640386690099558518869242613297205354760",
  "12144202410320441979071584424414025310060317967746334851264572587065074260532",
  "5254765675260654814294688813257482974592802495396537006295515719853642282120",
  "18307601812382224073258587307302448940286615345641019324904373422560329188092",
  "5719539954483241728880640964338789036485120873394157471810887969821667786001",
  "262469453736275996817758698531805567455820392058222578951289784685556101088",
  "545724071308068387235198235731500024708172419635181131436654639399104680591",
  "15496503259957892138984178843806224825971453865934818984227649522561359573584",
  "2890732946018211514837502500318414825684585659155324970702573058255672047835",
  "10358238915711002998913951129059109938616087204280749559773577551728465764145",
  "5618781438293565557579336326697810968178132708810860625445827183964960742974",
  "19206193659768391423958141442956858646622671657157907228710068184347275458262",
  "15785388216685597397723388753458935878861506948252006242148358263356739010029",
  "1214101022888788799329481266101002239660539687593995413291495593931777322731",
  "17231263517466091652737595957558275968461217773835144371810757859864861528142",
  "1607073090696874694452152936933777818424725525709182567239329554495815999467",
  "9585934164157433788520674178841859083146423978924973820745611389790285399948",
  "12069308393009426418435892005902865228965205458083193170136633598375188959425",
  "16749464947217514134131263218689325959988524474079209910992659159928927129927",
  "13486333351849447110535150924958840607363856320660876327896226993934900044006",
  "1990595508910992180930411035225405939172418358459603927866933679951942309149",
  "11172749387140831443614035952441820433232446488252312362519021715097734682153",
  "9489007305755140285121630580444875327166225369269110056891204588666806987939",
  "21075724111439795966490658115184133725014485860536745786861389602065655094162",
  "12972515573905843341762196688035532828166284282238260138208876528931192089554",
  "4390801942827558799759965309753647321319170065725871341851187272542728151125",
  "7191270122279510530912114804752746958892230844350214725344939308334480190609",
  "6587609224564762047691546185796527624179643508996008858848939747574218061330",
  "21319133714227717108320350891788506400881969023547761977169552232463433208446",
  "17586102049375387020382165945344508286815889204159350510582751544477377099803",
  "921986916590211082601873819253005327506726451370246450895623592364993892981",
  "7999829972184239608670624933103922189184112697603937179892854484962360011848",
  "7921284533820903923750939858663006182817718616219731033030730795143106860349",
  "20663334659366633044824978940150539051608561975367443949323046818066765758270",
  "9343254561660832557855114463093031815816490876657903325982655128097494753893",
  "16878566769339007664241200559397898827729848902280986119811273012858382538615",
  "14577644201471431863655033464196961448062270195501903252959572566883009820102",
  "14401810711291531630817624830041615236968288846082125251388665386626058729841",
  "11343128020330387529034423713911953927047559421133281315034135059428527517967",
  "14701865085468169000525296020169454303403088175765532390469746417964185578105",
  "20222063267408615181446534022466717316204234690681943784524380929645897984357",
  "13071529916058955464772069219854483815495555334663126171235510080437975140458",
  "7650306501297814035883292488259766795744906077627578859605366344058914332097",
  "19395246381647683226419398137530399685109885996216688446504087965653979403128",
  "9277511333604039809903592718374418170940235941807349321744336771022919958141",
  "9483300893577244032398132325418730420863370632543992263897713647786055806492",
  "21520601542811945826643581754791012247598418172355311483551467654090963679230",
  "579521628749334272317890487202561460178948568674974803528821488815459919187",
  "8711800138956692683726843291450615614855788973154909073828833200661009011442",
  "2630902628404422781848779199157825900271604470489399970438677616238706103050",
  "14405026008413555623440461802828900350636634784104096363837491212266775807325",
  "9515833138270295916304400935133102143115120811881766099410579018321449082305",
  "9525224336550738466727889917258260610763960746254911747729232909513630645451",
  "1373815999376623505095316708471704239432132485730343998478675697248293177100",
  "15374366691567443560858158702605986062069942705003868139156848575787374330310",
  "3032019660966092111546197162418387583581125845149122425677449067954272912674",
  "12010005344611051008628924822805141725222052479067006757431974681998576650547",
  "5765622530968704760027281639746010126113333092521527845017472663716397210858",
  "18169525028783416583314510808729633982350453205454771229881072420712413877867",
  "2588635529306542394247791908605969164578648274543794979934990519654391281483",
  "7054653091052701193310861824686354822704888474836144380831456416529140381307",
  "2935048497968247247621034425566553302471905993760234425716547131007403972487",
  "11704829962697127229959271026968130570345489475996691834222314121119145908523",
  "13038205732682160843022949663363268994900182512765687178115573734803620216450",
  "18401849923045529490062309842529188161243724836420870859817865226236599593378",
  "2995764660721500953085699091870207598291559427369190125224393280559021070953",
  "18963691667235534716306527380356396160799010182966794420380727716103954335132",
  "4158816275006468680529302531692978077334766682673598576861739446115165351208",
  "2403422460791760921574782951804633337786175969520354787028321406171378030028",
  "16575290997081941275784801583303386684425314808042635896550976044607886525354",
  "13615147040770878632417495970027568797632900874516625829489480314109774683448",
  "2614271114882812658326245496510647740595405444517258128500808025092250752774",
  "3697394871918190225714694761327367393967585400744839198772904968392045458815",
  "17385043747374518615891773428130067101611542914754268663436020089259821154290",
  "3397480284355539746922147123966243666811478804304045463619878978769745856802"
], Y1 = z(
  "21888242871839275222246405745257275088548364400416034343698204186575808495617"
), d0 = z(
  "52435875175126190479447740508185965837690552500527637822603658699938581184513"
);
function M1(m = !1) {
  return m ? d0 : Y1;
}
const y0 = c0.map((m) => z(m));
class g0 {
  constructor(h, s, o) {
    this.l = z(0), this.r = z(0), this.rounds = h, this.k = s, this.field = o;
  }
  inject(h) {
    this.l = this.l.add(h).mod(this.field);
  }
  mix() {
    for (let s = 0; s < this.rounds - 1; s++) {
      const y = this.k.add(this.l).add(y0[s]).mod(this.field).modPow(5, this.field).add(this.r).mod(this.field);
      this.r = this.l, this.l = y;
    }
    const h = this.k.add(this.l).mod(this.field);
    this.r = h.modPow(5, this.field).add(this.r).mod(this.field);
  }
}
function m0(m, h, s, o, y = Y1) {
  const c = new g0(s, z(o), y);
  for (const _ of m)
    c.inject(_), c.mix();
  const N = [c.l];
  for (let _ = 0; _ < h - 1; _++)
    c.mix(), N.push(c.l);
  return N;
}
function v0(m, h = !1) {
  const s = M1(h);
  let o = z(m).mod(s);
  return o.lesser(z(0)) && (o = o.add(s)), o;
}
const D1 = (m, h, s = !1) => (...o) => m0(
  o.map((y) => v0(y, s)),
  1,
  m,
  h,
  M1(s)
)[0];
function Z1(m, h = !1) {
  return D1(1e3, m, h);
}
const w0 = (m, h = !1) => D1(4, m, h), b0 = (m, h = !1) => (...s) => w0(m, h)(...s).remainder(16).toJSNumber();
let J1;
try {
  J1 = [
    [1e3, 0],
    [923, 382],
    [707, 707],
    [382, 923],
    [0, 1e3],
    [-383, 923],
    [-708, 707],
    [-924, 382],
    [-1e3, 0],
    [-924, -383],
    [-708, -708],
    [-383, -924],
    [-1, -1e3],
    [382, -924],
    [707, -708],
    [923, -383]
  ].map(([m, h]) => ({ x: new t1(m, 1e3), y: new t1(h, 1e3) }));
} catch (m) {
  console.error("Browser does not support BigInt.", m);
}
const l1 = (m, h, s) => J1[s(m.x.valueOf(), m.y.valueOf(), h.valueOf())], L0 = (m, h) => ({
  x: m.x.sub(h.x),
  y: m.y.sub(h.y)
}), S0 = (m, h) => m.x.mul(h.x).add(m.y.mul(h.y)), _1 = (m) => m, w1 = (m, h) => ({
  x: h.x.mul(m),
  y: h.y.mul(m)
}), I0 = (m, h) => _1(new t1(1).sub(h.x.sub(m.x).abs())).mul(
  _1(new t1(1).sub(h.y.sub(m.y).abs()))
), M0 = (m, h, s) => {
  let o = new t1(0);
  for (const y of m) {
    const c = L0(s, y.coords);
    o = o.add(
      I0(
        w1(h.inverse(), y.coords),
        w1(h.inverse(), s)
      ).mul(S0(w1(h.inverse(), c), y.gradient))
    );
  }
  return o;
};
let R1 = z(1);
const N0 = (m, h) => m, X1 = (m, h) => {
  const s = m.mod(h);
  return s.s.toString() === "-1" ? s.add(h) : s;
}, B0 = (m, h, s) => {
  const o = {
    x: m.x.sub(X1(m.x, h)),
    y: m.y.sub(X1(m.y, h))
  }, y = {
    x: o.x.add(h),
    y: o.y
  }, c = {
    x: o.x,
    y: o.y.add(h)
  }, N = {
    x: o.x.add(h),
    y: o.y.add(h)
  }, _ = {
    coords: o,
    gradient: l1(o, h, s)
  }, S = {
    coords: y,
    gradient: l1(y, h, s)
  }, M = {
    coords: c,
    gradient: l1(c, h, s)
  }, l = {
    coords: N,
    gradient: l1(N, h, s)
  };
  return M0(
    [_, S, M, l],
    h,
    m
  );
}, T1 = 32;
function b1(m, h) {
  let { x: s, y: o } = m;
  h.mirrorY && (s = Math.abs(s)), h.mirrorX && (o = Math.abs(o));
  const y = { x: new t1(s), y: new t1(o) };
  let c = new t1(0);
  const N = [];
  for (let S = 0; S < 3; S += 1)
    N.push(
      B0(
        y,
        new t1(h.scale * 2 ** S),
        b0(h.key, h.bls)
      )
    );
  c = c.add(N[0]), c = c.add(N[0]), c = c.add(N[1]), c = c.add(N[2]), c = c.div(4), R1 = N0(R1, z(c.d)), c = c.mul(T1 / 2), h.floor && (c = c.floor()), c = c.add(T1 / 2);
  const _ = c.valueOf();
  return Math.floor(_ * 100) / 100;
}
const L1 = 1e5;
function x0() {
  const m = M1(Q.bls).divide(16384), h = Z1(Q.planetHashKey, Q.bls), s = {
    key: Q.spaceTypeKey,
    bls: Q.bls,
    scale: Q.perlinLengthScale,
    mirrorX: !1,
    mirrorY: !1,
    floor: !0
  }, o = { ...s, key: Q.biomeBaseKey };
  O1.on("message", ({ x: y, y: c, s: N }) => {
    const _ = [];
    for (let S = y; S < y + N; S += 1)
      for (let M = c; M < c + N; M += 1) {
        const l = h(S, M);
        if (l.lesser(m)) {
          const d = { x: S, y: M };
          _.push({
            ...d,
            h: l.toString(16).padStart(64, "0"),
            p: b1(d, s),
            b: b1(d, o)
          });
        }
      }
    O1.postMessage({
      x: y,
      y: c,
      s: N,
      l: _,
      p: b1({ x: y + N / 2, y: c + N / 2 }, { ...s, floor: !1 })
    });
  });
}
async function k0() {
  const { values: m } = $1({
    options: {
      wallet: { type: "string" },
      "inner-radius": { type: "string" },
      pattern: { type: "string", default: "spiral" },
      cores: { type: "string", default: "1" },
      chunks: { type: "string", default: "0" },
      minutes: { type: "string", default: "0" },
      center: { type: "string" }
    }
  });
  if (!m.wallet || !m["inner-radius"]?.trim())
    throw new Error(
      "Usage: node explore.mjs --wallet <wallet-directory> --inner-radius <live-radius> [--pattern spiral|swiss|center|center2] [--cores n] [--chunks n] [--minutes n] [--center x,y]"
    );
  const h = m1(m.wallet), s = Number(m["inner-radius"]), o = Number(m.cores), y = Number(m.chunks), c = Number(m.minutes);
  if (!Number.isFinite(s) || s < 0 || s >= L1 || !Number.isSafeInteger(o) || o < 1 || o > 32 || !Number.isSafeInteger(y) || y < 0 || !Number.isFinite(c) || c < 0)
    throw new Error("Invalid radius, core count, chunk limit or duration");
  const N = JSON.parse(await A1(m1(h, "game.json"), "utf8"));
  if (N.chainId !== Q.chainId || N.world?.toLowerCase() !== Q.world)
    throw new Error(
      "Save belongs to another World. Use this round's wallet folder."
    );
  const _ = JSON.parse(
    await A1(m1(h, "homeLocations.json"), "utf8")
  );
  if (!_[0]?.coords) throw new Error("The wallet has no saved home");
  const S = _[0], { x: M, y: l } = S.coords;
  if (!Number.isSafeInteger(M) || !Number.isSafeInteger(l) || Z1(Q.planetHashKey, Q.bls)(M, l).toString(16).padStart(64, "0") !== S.hash?.toLowerCase().replace(/^0x/, ""))
    throw new Error("Saved home does not match this round's map");
  if (m.center !== void 0 && !/^-?\d+,-?\d+$/.test(m.center))
    throw new Error("Use --center=x,y with integer coordinates");
  const d = m.center === void 0 ? _[0].coords : (() => {
    const [Y, D] = m.center.split(",").map(Number);
    return { x: Y, y: D };
  })(), v = Math.hypot(d.x, d.y);
  if (!Number.isSafeInteger(d.x) || !Number.isSafeInteger(d.y) || v < s || v >= L1)
    throw new Error(
      "The exploration center must be between the inner circle and the world edge"
    );
  const H = (/* @__PURE__ */ new Map([
    ["spiral", e0],
    ["swiss", r0],
    ["center", n0],
    ["center2", i0]
  ])).get(m.pattern);
  if (!H) throw new Error("Unknown exploration pattern");
  const $ = new H(d, u1);
  let U;
  const F = [], E = /* @__PURE__ */ new Set();
  let a = $.fromChunk, g = 0, L = 0, b = 0, O = 0, I = !1, R, X;
  const V = c ? Date.now() + c * 6e4 : 1 / 0;
  function T() {
    I = !0;
  }
  function W(Y) {
    R ??= Y, T();
  }
  function q(Y) {
    if (!Y && b === 0) return;
    b = 0, (Y ? U.compact() : U.flush()).then(
      () => console.log(`saved ${g} explored chunks`),
      W
    );
  }
  async function a1() {
    for (; !I && Date.now() < V && (!y || L < y); ) {
      const Y = a;
      a = $.nextChunk(Y);
      const { x: D, y: Z } = Y.bottomLeft, J = Math.max(D, -D - u1, 0), r1 = Math.max(Z, -Z - u1, 0), e1 = J * J + r1 * r1, K = `${D},${Z}`;
      if (e1 >= s ** 2 && e1 < L1 ** 2 && !E.has(K) && !U.has(D, Z, u1))
        return E.add(K), L += 1, { x: D, y: Z, s: u1, key: K };
      ++O % 8192 === 0 && await H1();
    }
  }
  async function f1(Y) {
    const D = new AbortController(), Z = (J) => D.abort(new Error(`Exploration worker exited early (${J})`));
    Y.once("exit", Z);
    try {
      for (let J; J = await a1(); ) {
        const r1 = j1(Y, "message", { signal: D.signal });
        Y.postMessage(J);
        const [e1] = await r1;
        E.delete(J.key), U.add(e1), g += 1, ++b >= 32 && q(!1);
      }
    } catch (J) {
      W(D.signal.reason ?? J);
    } finally {
      Y.off("exit", Z);
    }
  }
  process.on("SIGINT", T), process.on("SIGTERM", T);
  try {
    U = await t0(h), await U.compact();
    let Y = Date.now();
    if (X = setInterval(() => {
      const D = Date.now() - Y >= 3e4;
      D && (Y = Date.now()), R || q(D);
    }, 500), !I) {
      for (let D = 0; D < o; D += 1) {
        const Z = new z1(new URL(import.meta.url));
        Z.on("error", W), F.push(Z);
      }
      await Promise.all(F.map(f1));
    }
  } finally {
    clearInterval(X);
    try {
      await Promise.all(F.map((Y) => Y.terminate()));
    } finally {
      try {
        await U?.close();
      } finally {
        process.off("SIGINT", T), process.off("SIGTERM", T);
      }
    }
  }
  if (R) throw R;
  console.log(`done ${g} explored chunks -> ${h}`);
}
Q1 ? await k0() : x0();
