# Comparing tissue patterns across subjects

A patient with several sections contributes information about variation within that person. Counting each section as an independent patient would give that person greater influence. XinPing therefore starts with a measurement per **whole section**, averages replicate sections within each person at each level, and gives every eligible person equal weight in the group estimate.

## Choose the comparison

1. Choose a section metric and keep its definition, cell labels, coordinate scale and distance rule consistent across the study.
2. Select one axis and two distinct levels A and B. For a time comparison, hold organ and tissue context fixed. For an organ comparison, hold context and time fixed. For a context comparison, hold organ and time fixed. Stratum labels must match exactly.
3. Use a stable pseudonymous subject ID across all sections and cohorts. Mapping a different section ID as the subject for every image would count a person with several sections multiple times. A study without mapped subject IDs remains at section level.
4. Select paired or independent groups according to the sampling design. The program always reports **B minus A**. A positive change means the metric is higher in B. For a fraction, a change of 0.08 corresponds to 8 percentage points.

## Trace a result

Within each cohort, the program averages the available section values separately for each person at each level. A missing section value is omitted from that mean and counted as missing. Zero is a valid value. An undefined contrast stays empty.

| Design | Included subjects | Statistic |
| --- | --- | --- |
| Paired | At least one usable section at both levels | Mean of the individual differences, each calculated as the person's mean in B minus their mean in A |
| Independent | At least one usable section and an ID recorded in just one of A or B within the selected stratum | Mean of the subject means in B minus the corresponding mean in A |

Consider a paired comparison of median nearest-target distance across visits. The first person's two sections at visit A have medians of 1 and 3 µm. Their mean is 2 µm. A median of 5 µm at visit B gives a change of 3 µm. A second person with values of 8 µm at A and 9 µm at B has a change of 1 µm. The mean paired change is (3 + 1) / 2 = **2 µm**. Each person contributes half the estimate.

The selected section count includes missing and subsequently excluded sections. The used count sums the usable sections for included subjects. The missing count uses sections as its unit. The remaining exclusion counts use subjects. To reconcile counts, give each selected subject exactly one outcome in this order.

1. Remove validation subjects with IDs present anywhere in Discovery. The exclusion applies across all organs, visits and contexts, even if the Discovery endpoint was missing.
2. Count subjects without any usable measurement separately. Their sections also contribute to the missing-section count.
3. In a paired comparison, exclude subjects with usable data at just one level. In an independent comparison, exclude subjects recorded at both levels even when all outcomes at one level are missing.
4. Include the remaining subjects, weighting each person's available sections equally within a level.

## Uncertainty and influence

| Output | Minimum support | Calculation |
| --- | --- | --- |
| Point estimate | One complete pair or one person per group | Equal subject weights after section averaging |
| Omission range | Two pairs or two people per group | Recalculate after omitting each included person in turn. Both levels of a pair leave together. Report the smallest and largest remaining estimates. |
| Randomization p | Two pairs or two people per group | Compare the absolute observed contrast to its distribution under the exchangeability assumptions below. Count equal values in the tail. |
| 95% interval | Five pairs or five people per group | Resample people with replacement 2,000 times, keeping pairs intact or sampling within each independent group. Use the 2.5th and 97.5th percentiles, with linear interpolation between successive sorted estimates. |

For pairs, the null calculation reverses the sign of each person's change independently. This requires that the paired labels be exchangeable under the null, or that the changes have a symmetric distribution around zero. For independent groups the calculation reallocates whole subjects while preserving group sizes. This requires exchangeability of subject-level outcomes within the selected stratum. Study design, case mix and batch effects determine whether these assumptions are credible.

For *n* pairs there are 2ⁿ sign assignments. For *n* people in two independent groups there are as many allocations as ways of choosing the smaller group. Up to 32,768 assignments, the program enumerates every allocation, including the observed assignment. The exact p value is the fraction at least as extreme as observed. Repeated values retain their assignment multiplicities. Larger sets use 4,999 random allocations. If *h* are at least as extreme, the reported p value is (*h* + 1) / 5,000. The report displays four decimal places where needed to distinguish adjacent Monte Carlo probabilities above 0.001. The CSV preserves the full numeric result.

The mean of section fractions 1/10 and 1/5 equals a single-section fraction of 3/20. Binary rounding can separate these means by one machine step. Before sign testing or subtracting a common baseline, the program treats a difference within four machine epsilons of the larger absolute operand as zero. To identify rounding residuals near zero it uses four machine epsilons times the smallest nonzero input magnitude. For a paired change, those inputs include the original subject means at both levels. When group means tie at this precision, observations with exactly equal weight in both groups cancel before the final check. Changes from 20% to 21% and from 70% to 69% therefore give a mean difference of zero.

In a randomization test, the usual tie margin is 64 machine epsilons times the largest absolute working value. If this margin multiplied by the number of subjects reaches the smallest nonzero working magnitude or the gap between distinct independent observations, a small measurement could be lost. For a nonzero contrast the program then expresses the recorded binary values in common integer units and compares the undivided sums exactly. The assignments, random stream and treatment of tied allocations stay the same.

The interval describes resampling variability. The omission range shows the influence of each person. Small samples can yield discrete p values and narrow or coincident bootstrap limits. Interpret interval coverage in light of the sampling design and the number of contributing subjects. Each comparison has a nominal p value. Searching multiple axes, cell pairs or radii requires a separate multiplicity plan.

## Discovery and validation

Both cohorts use the same metric and comparison rules. The program checks for shared subject IDs **across the entire study**, including sections outside the chosen strata and sections with missing metrics. A shared ID remains available for Discovery and is removed from the validation subject comparison, preserving the original discovery estimate. Section summaries remain available for both cohorts after reveal. The study-wide number of shared IDs can exceed the number removed from a particular contrast because of the selected strata. Independent sampling depends on recruitment and specimen provenance. Check for duplicate enrollment under different IDs and reused labels across centers.

Read the direction of each estimate alongside group sizes, uncertainty and omission ranges. Assess whether tissue handling, sampling and annotation support the same biological interpretation in both cohorts. The [patient benchmark](verification.md#patient-level-benchmark) shows how identical analysis rules can yield opposite directions in two samples.

## Reproduce the comparison

The module `src/contrast.js` reads a section ID, subject ID, organ, context, time, cohort and a finite number or null for each section. Cohort labels are `Discovery` and `Validation`. Duplicate section IDs and nonnumeric values raise an error. Identical levels produce an empty comparison.

Section and subject IDs are sorted before aggregation and resampling. Independent groups use a fixed lexical order of the level names during sampling. Swapping A and B therefore reverses the estimate and mirrors its interval while preserving the randomization p value. A paired comparison reverses the sign of each complete subject difference. Compensated summation retains small residuals when a large observation is removed. The integer seed is converted to an unsigned 32-bit value. Testing and bootstrap resampling use separate deterministic streams. The same settings and input return the same results after row reordering. The method and draw count describe the randomization calculation. The Monte Carlo count excludes its observed-assignment correction.

In the analysis package, `donors.csv` identifies the subjects who contributed to the contrast. `contrasts.csv` supplies the corresponding group estimates and exclusions. Both files include the fixed strata, cell pair, radius in µm, simulation status and seed. The fixed field for the axis being compared is blank. Means, differences and intervals retain the original metric unit. For example, a fraction change of 0.08 in a CSV appears as +8 percentage points in the printable report. The q values in `sections.csv` adjust whole-section tests separately within each cohort. This adjustment is distinct from the subject-level test.

Use `eligibility.csv` to trace each selected subject through the inclusion rules. The table gives all matching section counts (`totalA`, `totalB`), usable counts before applying exclusions (`nA`, `nB`), the number of missing measurements and one status. In `contrasts.csv`, `excludedShared` counts selected validation subjects previously recorded in discovery. `excludedUnusable` counts the remaining subjects with no usable measurement. `fixedPlan` records the current plan lock and `priorReveal` identifies comparisons made after viewing the second cohort under an earlier plan. Treat these comparisons as exploratory.

To run the analytical checks from the source directory, use `node --test tests/contrast.test.cjs`. They cover known paired and independent contrasts, an exhaustive independent allocation oracle, missing values, cohort overlap, ties, input order and random seeds.

Run `python -B tests/fraction_oracle.py` to verify 100 paired and 100 independent comparisons against Python rational arithmetic. Each synthetic subject contributes one to four sections per observed level. The check enumerates the assignments, verifies every exact p value and checks both means, the contrast and the leave-one-subject-out limits within 10⁻¹².

[User guide](guide.md#compare-patients) · [Spatial methods](statistics.md) · [Three tissue contexts](parallels.md)
