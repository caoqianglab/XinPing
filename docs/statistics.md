# Reading the spatial measurements

## What does a contact mean?

Each section is a separate two-dimensional field. XinPing converts the coordinates of annotated cells or capture spots to micrometers on import. The definitions below use cells as the example. For multicellular assays every distance is between spot centers. Choose a source label A, a target label B and a positive radius r. A source has a neighbor if a distinct target centroid in that section falls within the closed disk of radius r. This geometric definition permits comparisons across fields measured at the same scale. It cannot establish membrane contact, signaling, cell lineage, tissue function or therapeutic response.

All section calculations include every supplied cell in the field. A source in one section cannot acquire a neighbor from a different section, even if their coordinates and subject IDs match. Coordinates use the same scale along both axes. Two different cells at the same location have distance zero. Check coincident centroids against the original annotations.

For a calibrated pixel grid, the input reader multiplies the coordinate and scale as decimal significands and combines their exponents before conversion to a floating-point micrometer value. Numeric inputs and unusually long coordinate fields use the browser's standard numeric representation. A pixel index of 200001 at 0.1 µm per pixel therefore maps to 20000.1 µm. Tests in `tests/calibration.test.cjs` check ninety-nine interior points and two endpoints on a one-dimensional grid at fourteen calibrations.

| Quantity | Definition | Interpretation |
| --- | --- | --- |
| Contacted | Number of A cells with at least one B neighbor | A source with several neighbors contributes once. |
| Contact fraction | Contacted divided by number of A cells | Answers “What share of A lies near B?” Reversing A and B can change the answer. |
| Median distance | Median over A of the Euclidean distance to the closest distinct B in the field | Includes sources whose closest B is beyond r. Averages the two central distances for even sample sizes. |
| Observed edges | Number of ordered A to B pairs at distance at most r | A source with three B neighbors contributes three edges. |
| All edges | All ordered pairs of distinct cells at distance at most r, across all types | Each unordered geometric pair contributes two ordered edges. |
| Expected edges | Average ordered A to B count under uniform reassignment of labels to positions, holding label counts fixed | Accounts for the number of spatial opportunities and the abundance of both labels in that field. |
| Enrichment | log₂[(observed + 0.5)/(expected + 0.5)] | Positive values indicate more edges than expected under this label model. The half-edge correction stabilizes sparse counts. |

When A equals B, each neighboring pair contributes two directed edges and each cell is excluded from its own neighbor list. When A differs from B, reversing the labels preserves edge counts and enrichment. The interaction matrix is therefore symmetric, even though contact fractions and nearest distances have a direction. The matrix includes all phenotypes present in the selected section.

If a section lacks source cells or lacks a distinct candidate target, its contact fraction and nearest distance are unavailable. The counts still describe the observed composition. When both labels have eligible cells but are far apart, the contact fraction is zero and the nearest distance remains defined. A zero expected count leaves enrichment and its test undefined. Missing results are distinct from zero throughout the engine.

## Reference calculation

Write N for the number of cells and M for the number of ordered edges in the complete geometric graph at r. Let a and b be the numbers of A and B cells. The number of possible ordered pairs is K = a × b if the labels differ and a × (a − 1) if the labels coincide. For N ≥ 2 the expectation is

    E = M × K / [N × (N − 1)].

At any two distinct positions the probability of observing this ordered pair under random relabeling is K / [N × (N − 1)]. Summing that probability over the M ordered edges gives E. With fewer than two cells there are no opportunities.

When M × K exceeds the exact integer range of a floating-point value, the program computes the integer quotient and remainder before converting the expectation to a decimal. This preserves a log₂ ratio of exactly zero for a neutral count. A 146,499-point test contains 3,117 mutually separated clusters of 47 points. It has exactly 1,684,750 observed and expected A-to-B edges.

For example, a field containing two A cells, two B cells and one other cell has 20 possible ordered pairs. If eight of those pairs lie within the radius, the expected number of A to B edges is 8 × 4 / 20 = 1.6. Two observed edges give log₂(2.5/2.1), approximately 0.252. The contact fraction can be either 0.5 or 1 in that example, depending on whether one or both A cells contribute the edges.

## Conditional randomization

The section test concerns the **edge count** for the selected pair at the selected radius. A Fisher–Yates shuffle permutes labels among the fixed positions in each section. It preserves label frequencies, the observed tissue mask as sampled by the cells, and the geometric graph. It allows labels to move across annotated compartments. Strong regional gradients and unequal tissue coverage can therefore contribute to a departure from this reference.

For observed count O, expectation E and B shuffles with counts Oᵢ, the two-sided Monte Carlo value is

    p = [1 + number of i with |Oᵢ − E| ≥ |O − E|] / (1 + B).

Integer tail boundaries computed from the exact ratio for E include ties on both sides. The minimum attainable p is 1/(B + 1). Zero shuffles request descriptive summaries. A section must have positive expected count to enter the adjustment. For the m eligible whole sections, sort their p values from smallest to largest. The Benjamini–Hochberg adjusted value at rank i is the minimum of 1 and m × pⱼ / j over j ≥ i. Tied values receive the same adjustment.

The adjustment family is one pair and radius across eligible sections in a single cohort. Discovery and Validation each have their own adjustment and computational budget, including when the analytical module receives both cohorts in one call. The family excludes the region, other phenotype pairs, the radius curve and other settings tried interactively. Repeated sections from one person can be dependent. Use subject-level comparisons when the biological question concerns people. The section tests describe departures from a spatial null within individual fields.

To reproduce the permutations, retain the section and cell identifiers, the label assignments, coordinates, radius, shuffle count and seed. The program sorts cells by their identifiers using JavaScript string order, hashes the seed, region status and section identifier with FNV-1a over UTF-16 code units, and uses a separate Mulberry32 stream for each field. Bounded random indices use rejection sampling. Changing a display order leaves the section estimates unchanged if the identifiers are preserved.

## Compartment and region boundaries

- **Compartments.** A compartment groups source cells. Each source can reach any target in its section, including a target across the compartment border. The `nTarget` field in `zones.csv` counts targets physically inside the compartment. A compartment with no local targets can still have a positive contact fraction.
- **Drawn region.** A simple polygon includes centroids on its boundary. The region recalculates the graph, contacts, distances and expectation using cells inside the polygon for both endpoints. Its permutation result uses a separate random stream and receives no whole-section adjustment. The section, matrix and cohort results retain the entire original field. A region chosen after inspecting the map provides an exploratory comparison.
- **Radius curve.** Four descriptive calculations at 0.5r, r, 1.5r and 2r use the same cells. They are repeated evaluations of one field. No permutation claim is made for searching over these radii.
- **Edges of a field.** Neighbors outside the recorded area are unobserved. The program applies no extrapolation or boundary correction. Compare similarly sampled fields and check conclusions across reasonable radii.
- **Coordinate precision.** The program selects a decimal grid on which every coordinate converts to an integer and back without changing its stored value. The grid can use up to 16 decimal places in µm, with each scaled magnitude bounded by 2⁵² so that differences remain exact integers. If the field has no shared grid, the program checks each pair of coordinates along each axis and uses the original floating-point readings where no such grid exists. This keeps a pair on the distance boundary eligible when an unrelated centroid has finer precision. Squared-distance thresholds allow 32 machine epsilons of relative rounding error. Polygon membership and cell inspection use the same coordinate rule. When a point lies very close to an oblique edge, the polygon test resolves its side by integer arithmetic on the stored decimal coordinates. This preserves membership when the same outline is drawn in reverse. Inspection identifies the selected cell by section and cell ID, retaining distinct cells at the same position.

## Computation and safeguards

The radius search uses a uniform spatial grid with candidate checks confined to neighboring bins. A balanced two-dimensional search tree computes nearest distances independently of the chosen radius. The map displays at most 2,000 selected directed edges. The cap leaves numerical counts unchanged.

The engine accepts 150,000 cells, 5,000 sections, at most 128 phenotypes across the study, a polygon with up to 1,000 vertices, a radius between 0.001 and 10,000,000 µm, and 0 to 9,999 permutations. The browser offers Off, 99, 499 or 999 permutations.

Each cohort has separate limits of 30 million candidate checks for neighborhoods at the chosen radius and 30 million search-tree visits. The active section has an extra allowance of 90 million candidate checks for its extended radius curve. A drawn region has a separate search budget. If the geometry exceeds these limits, the calculation stops. Check coordinate units and section identities, reduce the radius or run smaller fields.

Permutation storage allows up to four million unordered edges per tested section. Each cohort has a permutation budget of 450 million work units, and a region has the same independent allowance. Each tested section uses B × (6N + M/2) units. If a test budget is exceeded, the affected family retains descriptive results and explicitly omits its tests. This prevents an arbitrary subset of sections from entering the adjustment.

## Independent checks

Run `node --test tests/engine.test.cjs` in the source directory. Tests compare the grid, nearest distances, curves, matrix and selected links against exhaustive ordered-pair enumeration on 90 generated fields. A six-cell example compares the Monte Carlo tail with all 720 label assignments for different-label and same-label queries. Additional checks exercise region boundaries, seeded row-order invariance, multiple testing, missing labels, the edge display limit and invalid inputs.

Run `node --test tests/engine.audit.test.cjs` for mixed-precision boundaries, polygon reversal, cell inspection, repeated sections from a single person, worker input checks, isolation of cohorts and region test budgets, and reproducibility of permutation and adjustment results after row reordering. The suite checks edge and contact counts against 800,000 exact integer distance comparisons at four radii across 2,000 translated decimal grids. A separate 90,000-cell lattice test checks four radii and an enclosing polygon against counts calculated from lattice offsets.

[Worked example](guide.md#start-with-four-points) · [Subject-level comparisons](comparison.md) · [Numerical verification](verification.md#single-section-benchmark)

