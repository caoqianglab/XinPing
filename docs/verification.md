# XinPing | Computational verification

A spatial calculation can agree with a reference implementation even when two patient cohorts give different biological estimates. The first benchmark tests the recovery of distances and neighbor counts within one section. The second traces the contrast from individual capture spots through replicate sections to patients and a separately sampled cohort.

Both public studies were reanalyzed with **XinPing 1.0.3** on Windows. The single-section analysis ran in Microsoft Edge and the patient comparison in Chrome. Independent calculations used Python 3.11.9, NumPy 2.4.6 and SciPy 1.17.1. The public tissue measurements and the simulated training study were analyzed separately. Patient observations remain outside the software distribution.

## Single-section benchmark

The [10x Genomics Xenium breast cancer output, replicate 2](https://cf.10xgenomics.com/samples/xenium/1.0.1/Xenium_FFPE_Human_Breast_Cancer_Rep2/Xenium_FFPE_Human_Breast_Cancer_Rep2_outs.zip) supplies the coordinates in `outs/cells.csv.gz`. The [GSE243275 annotation workbook](https://ftp.ncbi.nlm.nih.gov/geo/series/GSE243nnn/GSE243275/suppl/GSE243275_Barcode_Cell_Type_Matrices.xlsx) accompanies the [study by Janesick and colleagues](https://doi.org/10.1038/s41467-023-43458-x). Joining cell IDs to the worksheet `Xenium R2 Fig1-5 (supervised)` matched all 118,752 cells. The analysis retained all 20 labels, including 3,477 cells marked `Unlabeled`.

The query used section `S1R2`, source `CD8+_T_Cells` and neighbor `Invasive_Tumor`. There were 4,948 sources and 15,759 targets. The median distance from each source to its closest target was **145.79632 µm**. The fraction within a given radius answers a complementary question.

| Radius | Sources with a neighbor | Fraction | Directed source-to-target edges |
| ---: | ---: | ---: | ---: |
| 15 µm | 282 | 5.70% | 467 |
| **30 µm** | **671** | **13.56%** | **3,133** |
| 45 µm | 980 | 19.81% | 9,026 |
| 60 µm | 1,218 | 24.62% | 18,582 |

An independent SciPy implementation used a spatial tree to reconstruct the radius graph and nearest distances. At 30 µm, the complete graph contained 2,118,726 directed edges across the 400 ordered label combinations. All 400 counts and all four radius profiles agreed. The largest absolute difference in matrix log₂ enrichment was 8.89 × 10⁻¹⁶ or less.

A rectangular region tested whether both endpoints stayed inside the outline. Its bounds in micrometers were `1747.3955768912215 ≤ x ≤ 5777.203040806955` and `1174.2687810610767 ≤ y ≤ 4299.728681789732`. A separate winding-number calculation reproduced the 26,606 included cells, 1,182 sources, 22 contacted sources and 102 directed edges. Both the section and region edge-count tests yielded *p* = 0.01 with 99 label permutations and seed 4231. A single section supports a spatial measurement within that field.

## Patient-level benchmark

The comparison asked how often a spot rich in T-cell markers lay near a spot rich in B-cell markers in tumors with different collagen-to-epithelial expression indices. The independent sampling unit was the patient. Repeated sections matter here because **21 of the 22 discovery patients contributed more than one section**.

| Source | Role | Patients | Sections | Capture spots |
| --- | --- | ---: | ---: | ---: |
| [GSE210616](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE210616) | Discovery | 22 | 43 | 56,567 |
| [Baylor Scott & White, Zenodo 15252874](https://zenodo.org/records/15252874) | Validation | 10 | 10 | 34,420 |

The external cohort came from the original `10x.visium.tar.gz` archive. The selection excluded the reanalysis of GSE210616 distributed alongside it. Checks of subject IDs, count matrix files and labeled coordinate maps found no matches across the two inputs.

### Defining the measurements

The following preprocessing took place before import. These steps define the input labels for this benchmark. XinPing accepts annotated positions from other pipelines.

1. Match each retained, nonempty, in-tissue spot to its expression profile by barcode. Convert the Visium lattice to micrometers using `x = 50 × array_col` and `y = 50 × √3 × array_row`.
2. Sum CD3D, CD3E and TRAC counts for the T-cell score and CD79A, CD79B and MS4A1 for the B-cell score. Divide each score by the total gene-expression count in the spot. Within each section, use the 90th percentile of each score across all retained spots, including zeros. Use linear interpolation and retain ties. A rich spot requires a positive score at or above the threshold.
3. Assign four mutually exclusive labels, `T-rich only`, `B-rich only`, `Dual-rich` and `Other`. Retain all four in the section geometry. These labels describe multicellular capture areas.
4. Sum counts across each section for a collagen panel (COL1A1, COL1A2, COL3A1) and an epithelial panel (KRT8, KRT19, EPCAM). Calculate `log₂[(1 + collagen sum) / (1 + epithelial sum)]`. Average the section indices equally within each person. Use the cohort median to assign group A at or below the median and group B above it. The cutoffs were 0.94633 and 3.96072, respectively, in Discovery and Validation. Group labels therefore refer to relative position within each cohort.

### Applying the fixed comparison

In **Contrasts** the tissue context indexed the two groups. The source was `T-rich only`, the neighbor was `B-rich only` and the outcome was contact fraction. At 105 µm the radius includes the six potential first-ring sites and excludes the next ring. The patient design was independent, with group B minus group A as the contrast. The plan was saved before appending the validation data. Each person contributed the average of their eligible section fractions.

| Cohort | A and B sizes | A mean | B mean | B − A in percentage points | 95% bootstrap interval | Two-sided *p* |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Discovery | 11 and 11 | 30.59% | 36.30% | +5.72 | −1.50 to +13.49 | 0.1702 |
| Validation | 5 and 5 | 28.59% | 24.72% | −3.88 | −14.44 to +7.58 | 0.5635 |

Differences use unrounded group means. The two estimates have opposite signs and both intervals include zero. The directional finding therefore did not replicate in the second cohort.

The choice of denominator had a measurable consequence. In Discovery, pooling the source spots within each group yielded **+3.53 percentage points**. Giving every section equal weight yielded **+4.71 points**. Giving each patient equal weight yielded **+5.72 points**. The first two calculations were independent sensitivity analyses. The third is the estimate reported in XinPing. The underlying section measurements were identical across the three calculations.

A six-neighbor calculation checked the spatial counts. An independent implementation checked patient eligibility, group means, 2,000 subject bootstraps, omission ranges and randomization using seed 4231. The original Discovery estimates remained unchanged after the second cohort was added. The Discovery randomization used 4,999 sampled allocations with a plus-one correction. An additional enumeration of all 705,432 assignments yielded 111,052 extreme allocations (*p* = 0.1574). All 252 Validation allocations fit within the enumeration limit, with 142 in the tail (*p* = 0.5635).

### Recalculate the differences from the group summaries

The [group table](benchmarks/visium-groups.csv) contains one row per cohort and index group. In each cohort, subtract the A entry from B in `pooled_fraction`, `section_mean` and `patient_mean`, then multiply by 100 for percentage points. The pooled fraction is `contacted_sources / source_spots`. The section mean gives equal weight to sections. The patient mean first averages sections from the same patient. The [patient contrasts](benchmarks/visium-contrasts.csv) retain differences and interval limits as proportions. The [single-section table](benchmarks/xenium.csv) provides the counts underlying the four-radius profile.

## Checks distributed with the software

The application includes an optional simulated study. Separate checks use synthetic fields and independent numerical calculations with known answers.

| Check | Evidence from the 1.0.3 verification |
| --- | --- |
| Simulated sections | A separate all-pairs calculation recovered 178,836 directed geometric edges in 41,710 observations across 88 sections. The 48 Discovery rows stayed identical after revealing 40 Validation sections. |
| Simulated group design | Exhaustive sign assignments reproduced the changes of +22.998 percentage points in six Discovery pairs and +22.754 points in five Validation pairs. The reference, tumor and inflammatory means were checked separately for each organ. |
| Boundary precision | At 0.12345678 µm per pixel, 101 alternating labels on a line produced all 100 eligible directed A-to-B edges. Tests evaluated 800,000 integer distance comparisons across 2,000 translated grids. Reversing a polygon preserved membership. |
| Patient arithmetic | Exact rational calculations covered 100 paired and 100 independent comparisons. Every exact *p* value agreed. The largest absolute discrepancy across the estimates, omission ranges and probabilities was below 1.4 × 10⁻¹⁶. |
| Capacity | A grid of 150,000 observations across 60 fields produced 4,900 A-to-B edges in each field, full contact and a median nearest distance of 10 µm. Permutations were off. |
| Windows browser workflow | Chrome and Edge tests covered widths from 360 to 1,440 CSS pixels and exercised mapping, cancellation, region drawing, group selection, plan fixation, export and reopening. Both runs recorded zero external requests and zero page errors. |
| Automated tests | All 101 Node.js tests passed, including checks of geometric counts, group estimates, cohort separation and file handling. |

### Run the checks locally

Use Node.js 24 for the JavaScript checks and Python 3.10 or later for the independent synthetic calculations. The browser scripts require Playwright and locally installed Chrome and Microsoft Edge. Run these commands from the source directory. They create generated test outputs in `checks`. Access to the public tissue datasets is unnecessary for this suite.

```shell
node tools/build.cjs
node --test tests/*.test.cjs
node tools/scale-check.cjs
python -B tests/fraction_oracle.py
node tools/guard-test.cjs checks chrome
node tools/guard-test.cjs checks msedge
node tools/patient-test.cjs checks chrome
node tools/patient-test.cjs checks msedge
node tools/session-test.cjs checks chrome
node tools/session-test.cjs checks msedge
node tools/map-test.cjs XinPing.html chrome
node tools/map-test.cjs XinPing.html msedge
node tools/browser-test.cjs checks chrome
node tools/browser-test.cjs checks msedge
python -B tools/check_exports.py checks/chrome checks/msedge
```

[User guide](guide.md) · [Spatial methods](statistics.md) · [Patient comparisons](comparison.md) · [Shared references](parallels.md)
