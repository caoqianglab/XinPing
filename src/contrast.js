/* Subject-level comparisons of section summaries. No DOM or network access. */
(function (root) {
  'use strict';

  const AXES = ['organ', 'context', 'time'];
  const EXACT_LIMIT = 32768;
  const MONTE_CARLO = 4999;
  const BOOTSTRAPS = 2000;
  const WORD = 4294967296;

  // Mulberry32 with separate, reproducible streams for testing and resampling.
  function stream(seed) {
    let state = seed >>> 0;
    return function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      let x = state;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return (x ^ (x >>> 14)) >>> 0;
    };
  }

  // Reject the partial last block rather than bias small indices with modulo.
  function pick(next, n) {
    const limit = WORD - WORD % n;
    let word;
    do { word = next(); } while (word >= limit);
    return word % n;
  }

  // Retain the residual separately, including when an influential subject is
  // removed from the total or two nearly equal group totals are subtracted.
  function parts(values) {
    let s = 0, correction = 0;
    for (const x of values) {
      const t = s + x;
      correction += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s;
      s = t;
    }
    return [s, correction];
  }

  function sum(values) {
    const [s, correction] = parts(values);
    return s + correction;
  }

  function safeScale(values) {
    let m = 0;
    for (const x of values) m = Math.max(m, Math.abs(x));
    if (!m || (m >= 1e-150 && m <= 1e150)) return 1;
    return 2 ** Math.max(-1022, Math.min(1023, Math.floor(Math.log2(m))));
  }

  function checked(value) {
    if (!Number.isFinite(value)) throw new RangeError('The contrast exceeds the numeric range.');
    return value === 0 ? 0 : value;
  }

  function mean(values) {
    if (!values.length) return null;
    if (values.every(v => v === values[0])) return values[0];
    const scale = safeScale(values);
    const estimate = checked((sum(scale === 1 ? values : values.map(v => v / scale)) / values.length) * scale);
    return Math.abs(estimate) <= residualTolerance(values) ? 0 : estimate;
  }

  function difference(sa, na, sb, nb) {
    return sum([sb[0] * na, -sa[0] * nb, sb[1] * na, -sa[1] * nb]) / (na * nb);
  }

  // Replicate sections can give 0.15000000000000002 for a mean of 0.1
  // and 0.2, although another subject's single section gives 0.15. This
  // is especially important before centering, which can amplify that
  // discrepancy into an apparent separation of two constant arms.
  const tie = (a,b) => Math.abs(a-b) <= 4 * Number.EPSILON * Math.max(Math.abs(a),Math.abs(b));
  function residualTolerance(values) {
    let minimum = Infinity;
    for (const v of values) if (v) minimum = Math.min(minimum,Math.abs(v));
    return Number.isFinite(minimum) ? 4 * Number.EPSILON * minimum : 0;
  }

  // Values with exactly the same total weight in A and B cancel. They
  // cannot improve the precision of the remaining, unequal contributions.
  function balanceTolerance(left, right) {
    const weights = new Map();
    for (const v of left) weights.set(v, (weights.get(v) || 0) - right.length);
    for (const v of right) weights.set(v, (weights.get(v) || 0) + left.length);
    for (const [v, w] of weights) if (!w) weights.delete(v);
    return residualTolerance(weights.keys());
  }

  function quantile(sorted, q) {
    const h = q * (sorted.length - 1);
    const i = Math.floor(h);
    return sorted[i] + (h - i) * (sorted[Math.ceil(h)] - sorted[i]);
  }

  function bootstrap(a, b, paired, seed) {
    if (a.length < 5 || (!paired && b.length < 5)) return null;
    const next = stream(seed ^ 0x3fd24ecd);
    const values = [];
    function replicate(v) {
      let s = 0, err = 0;
      for (let i = 0; i < v.length; i++) {
        const x = v[pick(next, v.length)], t = s + x;
        err += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s;
        s = t;
      }
      return [s, err];
    }
    for (let i = 0; i < BOOTSTRAPS; i++) {
      if (paired) values.push(sum(replicate(a)) / a.length);
      else {
        const sb = replicate(b), sa = replicate(a);
        values.push(difference(sa, a.length, sb, b.length));
      }
    }
    values.sort((x, y) => x - y);
    return [quantile(values, 0.025), quantile(values, 0.975)];
  }

  function leaveOneOut(a, b, paired) {
    let low = Infinity, high = -Infinity;
    const sa = parts(a), sb = parts(b);
    function track(x) {
      if (x < low) low = x;
      if (x > high) high = x;
    }
    for (const v of a) {
      const remaining = parts([sa[0], -v, sa[1]]);
      track(paired ? sum(remaining) / (a.length - 1) : difference(remaining, a.length - 1, sb, b.length));
    }
    if (!paired) {
      for (const v of b) track(difference(sa, a.length, parts([sb[0], -v, sb[1]]), b.length - 1));
    }
    return [low, high];
  }

  function feasible(n, k) {
    let count = 1;
    for (let i = 1; i <= k; i++) {
      count = Math.round(count * (n - i + 1) / i);
      if (count > EXACT_LIMIT) return false;
    }
    return true;
  }

  // Paired input a contains deltas. In independent samples both arms share
  // an origin, so centering affects neither the estimand nor its null distribution.
  function randomization(a, b, paired, seed, tolerance) {
    const n = a.length + b.length;
    const k = Math.min(a.length, b.length);
    const exact = paired ? 2 ** n <= EXACT_LIMIT : feasible(n, k);
    const next = stream(seed ^ 0xef39678b);
    const observed = Math.abs(paired ? mean(a) : difference(parts(a),a.length,parts(b),b.length));
    let magnitude = 0, smallest = Infinity;
    for (const group of [a, b]) for (const x of group) {
      magnitude = Math.max(magnitude, Math.abs(x));
      if (x) smallest = Math.min(smallest, Math.abs(x));
    }
    const margin = 64 * Number.EPSILON * magnitude;
    // Independent reallocations can exchange two close, nonzero values.
    // Their separation can be much smaller than either absolute value.
    if (!paired && observed > tolerance && margin * n < smallest) {
      const ordered = a.concat(b).sort((v,w) => v - w);
      for (let i=1; i<n; i++) {
        const gap = ordered[i] - ordered[i-1];
        if (gap < smallest && !tie(ordered[i],ordered[i-1])) smallest = gap;
      }
    }
    let zero = 0, inTail;
    // With widely separated scales the usual tie margin can swallow a
    // whole subject's contribution. Express the recorded binary values in
    // common integer units and compare the undivided statistics exactly.
    if (observed > tolerance && margin * n >= smallest) {
      const power = x => Math.max(-1074, Math.floor(Math.log2(Math.abs(x))) - 53);
      const unit = power(smallest);
      const integer = x => x ? BigInt(x / 2 ** power(x)) << BigInt(power(x) - unit) : 0n;
      a = a.map(integer);
      b = b.map(integer);
      zero = 0n;
      const total = group => group.reduce((s, v) => s + v, zero);
      const N = BigInt(n), offset = paired ? zero : BigInt(k) * (total(a) + total(b));
      const score = s => {
        const d = paired ? s : N * s - offset;
        return d < 0n ? -d : d;
      };
      const cutoff = score(total(paired || a.length === k ? a : b));
      inTail = s => score(s) >= cutoff;
    } else {
      const threshold = observed <= tolerance ? 0 : observed - margin;
      const total = paired ? 0 : sum(a.concat(b));
      inTail = s => Math.abs(paired ? s / n : s / k - (total - s) / (n - k)) >= threshold;
    }
    let extreme = 0, draws = 0;
    function record(x) {
      if (inTail(x)) extreme++;
      draws++;
    }
    if (paired) {
      if (exact) {
        function flip(i, s) {
          if (i === n) { record(s); return; }
          flip(i + 1, s + a[i]);
          flip(i + 1, s - a[i]);
        }
        flip(0, zero);
      } else {
        for (let d = 0; d < MONTE_CARLO; d++) {
          let s = zero, bits = 0;
          for (let i = 0; i < n; i++) {
            if ((i & 31) === 0) bits = next();
            s += bits & 1 ? a[i] : -a[i];
            bits >>>= 1;
          }
          record(s);
        }
      }
    } else {
      const pool = a.concat(b);
      if (exact) {
        function choose(start, left, subtotal) {
          if (!left) { record(subtotal); return; }
          for (let i = start; i <= n - left; i++) choose(i + 1, left - 1, subtotal + pool[i]);
        }
        choose(0, k, zero);
      } else {
        // A partial Fisher-Yates shuffle samples a uniform subset of size k
        // from any ordering left by the preceding draw.
        for (let d = 0; d < MONTE_CARLO; d++) {
          let s = zero;
          for (let j = 0; j < k; j++) {
            const pos = j + pick(next, n - j);
            const chosen = pool[pos];
            pool[pos] = pool[j];
            pool[j] = chosen;
            s += chosen;
          }
          record(s);
        }
      }
    }
    return {
      p: exact ? extreme / draws : (extreme + 1) / (draws + 1),
      method: exact ? 'exact' : 'monte-carlo',
      draws
    };
  }

  function summarize(rows, cohort, opts, discoveryIds) {
    const { axis, a, paired, seed } = opts;
    const excluded = { onlyA: 0, onlyB: 0, overlap: 0, missing: 0 };
    const groups = new Map();
    const subjects = [], eligibility = [];
    let usedSections = 0, excludedShared = 0, excludedUnusable = 0;
    for (const row of rows) {
      if (!groups.has(row.subject)) groups.set(row.subject, { a: [], b: [], totalA:0, totalB:0 });
      const group = groups.get(row.subject);
      group[row[axis] === a ? 'totalA' : 'totalB']++;
      if (row.value === null) { excluded.missing++; continue; }
      group[row[axis] === a ? 'a' : 'b'].push(row.value);
    }
    const left = [], right = [], differences = [];
    for (const subject of Array.from(groups.keys()).sort()) {
      const group = groups.get(subject);
      const nA = group.a.length, nB = group.b.length;
      const {totalA,totalB} = group;
      let status='Included';
      if (discoveryIds?.has(subject)) { excludedShared++; status='Seen in discovery'; }
      else if (!nA && !nB) { excludedUnusable++; status='No usable outcome'; }
      else if (paired && !nA) { excluded.onlyB++; status='No usable A'; }
      else if (paired && !nB) { excluded.onlyA++; status='No usable B'; }
      else if (!paired && totalA && totalB) { excluded.overlap++; status='Both levels in independent design'; }
      eligibility.push({subject,status,nA,nB,totalA,totalB,missing:totalA+totalB-nA-nB});
      if (status!=='Included') continue;
      const va = mean(group.a), vb = mean(group.b);
      const change = paired ? tie(va,vb) ? 0 : checked(vb - va) : null;
      if (nA) left.push(va);
      if (nB) right.push(vb);
      if (paired) differences.push(change);
      subjects.push({ subject, a: va, b: vb, delta: change, nA, nB });
      usedSections += nA + nB;
    }
    const nA = left.length, nB = right.length;
    const meanA = mean(left), meanB = mean(right);
    const result = {
      cohort, nA, nB, nPairs: paired ? nA : 0, meanA, meanB, delta: null,
      ci: null, p: null, method: 'unavailable', draws: 0, loo: null,
      subjects, excluded, sections: rows.length, usedSections, excludedShared, excludedUnusable, eligibility
    };
    if (!nA || !nB) return result;
    // Fix the order of groups for both random streams so swapping A and B
    // reverses the estimate and interval without changing sampled allocations.
    const reverse = !paired && a > opts.b;
    const rawX = paired ? differences : reverse ? right : left;
    const rawY = paired ? [] : reverse ? left : right;
    const pool = rawX.concat(rawY), scale = safeScale(pool);
    const anchor = rawX[0] / scale;
    const baseline = !paired && pool.every(v => Math.abs(v / scale - anchor) <= Math.abs(anchor) / 2) ? anchor : 0;
    const transform = v => baseline && tie(v/scale,baseline) ? 0 : v / scale - baseline;
    const x = rawX.map(transform), y = rawY.map(transform);
    // A paired subtraction inherits rounding from both original means.
    // Using the differences alone can assign a direction to balanced
    // changes such as 20% to 21% and 70% to 69%.
    const tolerance = residualTolerance(paired ? left.concat(right) : pool) / scale;
    const pointTolerance = tie(meanA,meanB) ? Math.max(tolerance,balanceTolerance(left,right)/scale) : tolerance;
    const restore = v => Math.abs(v) <= tolerance ? 0 : checked((reverse ? -v : v) * scale);
    const interval = values => values ? (reverse ? values.reverse() : values).map(restore) : null;
    const estimate = paired ? mean(x) : difference(parts(x),x.length,parts(y),y.length);
    result.delta = Math.abs(estimate) <= pointTolerance ? 0 : restore(estimate);
    if (nA >= 2 && nB >= 2) {
      Object.assign(result, randomization(x, y, paired, seed, pointTolerance));
      result.ci = interval(bootstrap(x, y, paired, seed));
      result.loo = interval(leaveOneOut(x, y, paired));
    }
    return result;
  }

  function compare(rows, options) {
    if (!Array.isArray(rows)) throw new TypeError('Expected an array of section summaries.');
    const opts = { organ: '', context: '', time: '', a: '', b: '', paired: true, seed: 4231, ...options };
    if (!AXES.includes(opts.axis)) throw new TypeError('Select organ, context or time as the contrast axis.');
    if (typeof opts.paired !== 'boolean') throw new TypeError('Choose paired or independent groups.');
    if (!Number.isSafeInteger(opts.seed)) throw new TypeError('The resampling seed must be an integer.');
    opts.seed = opts.seed >>> 0;
    const { axis, a, b, paired, seed } = opts;
    const fixed = AXES.filter(key => key !== axis);
    if (![a, b, ...fixed.map(key => opts[key])].every(v => typeof v === 'string')) {
      throw new TypeError('Contrast levels and fixed strata must be text.');
    }
    const ids = { Discovery: new Set(), Validation: new Set() };
    const selected = { Discovery: [], Validation: [] };
    const sections = new Set();
    for (const row of rows) {
      if (!row || !['section', 'subject', ...AXES].every(k => typeof row[k] === 'string') ||
          ![row.subject,row.section].every(id=>id.trim() && id.trim()===id)) {
        throw new TypeError('Each section requires subject and section IDs and text metadata.');
      }
      if (row.cohort !== 'Discovery' && row.cohort !== 'Validation') {
        throw new TypeError('The cohort must be Discovery or Validation.');
      }
      if (sections.has(row.section)) throw new TypeError('The comparison requires one summary per section ID.');
      sections.add(row.section);
      if (row.value !== null && !Number.isFinite(row.value)) {
        throw new TypeError('Use a finite number or a missing value for each section.');
      }
      ids[row.cohort].add(row.subject);
      if (a.trim() && b.trim() && a !== b && (row[axis] === a || row[axis] === b) &&
          fixed.every(key => row[key] === opts[key])) selected[row.cohort].push(row);
    }
    const overlap = Array.from(ids.Discovery).filter(id => ids.Validation.has(id)).sort();
    for (const group of Object.values(selected)) {
      group.sort((x, y) => x.section < y.section ? -1 : x.section > y.section ? 1 : 0);
    }
    return {
      axis, a, b, paired, seed, overlap,
      discovery: summarize(selected.Discovery, 'Discovery', opts),
      validation: summarize(selected.Validation, 'Validation', opts, ids.Discovery)
    };
  }

  const api = Object.freeze({ compare });
  root.NWContrast = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
