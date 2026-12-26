"""Verify patient-level summaries and exact randomization tails using rational arithmetic.

Use Python 3.10+ with Node.js available on PATH. No data files or third-party
packages are needed. The generated sections are software test cases.
"""
from fractions import Fraction
from itertools import combinations, product
from pathlib import Path
from random import Random
import json
import subprocess


def mean(values):
    return sum(values, Fraction()) / len(values)


def reference(a, b, paired):
    if paired:
        changes = [y - x for x, y in zip(a, b)]
        delta = mean(changes)
        leave_out = [(sum(changes) - x) / (len(changes) - 1) for x in changes]
        draws = [mean([x * s for x, s in zip(changes, signs)])
                 for signs in product([-1, 1], repeat=len(changes))]
    else:
        delta = mean(b) - mean(a)
        leave_out = ([(sum(b) - v) / (len(b) - 1) - mean(a) for v in b] +
                     [mean(b) - (sum(a) - v) / (len(a) - 1) for v in a])
        total = sum(a + b)
        draws = [(total - sum(group)) / len(b) - mean(group)
                 for group in combinations(a + b, len(a))]
    tail = Fraction(sum(abs(draw) >= abs(delta) for draw in draws), len(draws))
    return list(map(float, (mean(a), mean(b), delta, min(leave_out), max(leave_out), tail)))


def arm(size, label, paired, rng, rows):
    out = []
    for i in range(size):
        subject = str(i) if paired else label + str(i)
        values = []
        for _ in range(rng.randrange(1, 5)):
            den = rng.randrange(1, 13)
            x = Fraction(rng.randrange(den + 1), den)
            values.append(x)
            rows.append(dict(value=float(x), subject=subject, section=str(len(rows)),
                             cohort='Discovery', organ='T', context='T', time=label))
        out.append(mean(values))
    return out


def main():
    rng = Random(841002)
    cases, truth = [], []
    for paired in (True, False):
        for _ in range(100):
            m = rng.randrange(2, 6)
            n = m if paired else rng.randrange(2, 6)
            rows = []
            a = arm(m, 'A', paired, rng, rows)
            b = arm(n, 'B', paired, rng, rows)
            cases.append((rows, paired))
            truth.append(reference(a, b, paired))
    script = """
    const {compare} = require('./src/contrast.js');
    const cases = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    console.log(JSON.stringify(cases.map(([rows,paired])=>{
      const s=compare(rows,{axis:'time',a:'A',b:'B',organ:'T',context:'T',paired}).discovery;
      return [s.meanA,s.meanB,s.delta,...s.loo,s.p];
    })));
    """
    result = subprocess.run(['node', '-e', script], cwd=Path(__file__).resolve().parents[1],
                            input=json.dumps(cases), capture_output=True, text=True, check=True)
    estimates = json.loads(result.stdout)
    if len(estimates) != len(truth):
        raise ValueError('Incomplete patient test output.')
    error = 0
    for i, (actual, expected) in enumerate(zip(estimates, truth)):
        if len(actual) != len(expected) or actual[-1] != expected[-1]:
            raise ValueError(f'Exact tail mismatch in case {i}.')
        error = max(error, max(abs(x-y) for x,y in zip(actual, expected)))
    if error > 1e-12:
        raise ValueError(f'Maximum absolute difference {error} exceeds tolerance.')
    print(f'{len(truth)} patient comparisons, all exact p values agree. Maximum absolute difference {error:.6g}.')


if __name__ == '__main__':
    main()
