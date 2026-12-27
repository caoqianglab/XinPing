# XinPing

**How much of a difference between immune neighborhoods depends on who contributed the tissue?**

[**Download for Windows**](https://github.com/caoqianglab/XinPing/releases/download/v1.0.3/XinPing-1.0.3-Windows.zip)　·　[Single HTML file](https://github.com/caoqianglab/XinPing/releases/download/v1.0.3/XinPing.html)　·　[Illustrated guide (PDF)](https://github.com/caoqianglab/XinPing/releases/download/v1.0.3/XinPing-1.0.3-Guide.pdf)　·　[Read online](docs/guide.md)

A tissue section may contain thousands of immune cells. Some patients contribute several sections, others one. A comparison that gives every cell the same weight will favor patients whose specimens contain more of the population under study. The choice of denominator can change the magnitude of a spatial association even when every coordinate and every annotation stays fixed.

XinPing is an offline workbench for the spatial analysis of immune niches. It connects a neighborhood on a tissue map to the sections and patients that determine a group estimate. Investigators can examine tumor and inflammatory tissue against a common reference within each organ, then carry a defined comparison into a second cohort.

In **43 breast tumor sections from 22 patients**, the difference in proximity between two classes of lymphocyte-rich capture spots was **3.53 percentage points** when source spots were pooled and **5.72 points** when patients contributed equally. The section ledger makes it possible to locate the source of that difference.

## From a neighborhood to a patient

Consider a T cell with two B cells within 5 µm. A second T cell has neither B cell within reach. Half the T cells have a B neighbor, yet every B cell has a T neighbor. The two directions share the same pair of edges. They answer different biological questions.

![Two T cells and two B cells illustrate directional contact. Replicate sections are averaged within patients before the analysis plan is applied to a second cohort.](docs/figures/workflow.png)

*Figure 1. The unit of observation at each stage of a spatial comparison.* **a** Dashed circles mark the search radius around each T cell. Each source contributes at most once to the contact fraction. **b** In this illustrative group, the first patient's two sections contribute a mean of 50%. The second patient's single section contributes 90%. The group mean is 70%. **c** The investigator fixes the pair, radius, outcome and comparison before viewing the validation estimates. [Vector figure](docs/figures/workflow.svg) · [Reproduce the four-point example](docs/guide.md#start-with-four-points)

Three design choices connect the interpretation of a tissue map to the interpretation of a cohort.

- **Spatial scale.** Select an ordered pair in the neighborhood matrix. The map, the four-radius profile and the section table use that pair. A drawn region counts contacts with both endpoints inside the outline. The whole section remains the unit of measurement for patient comparisons.
- **Anatomical reference.** A tumor and an inflammatory lesion may both show abundant immune neighbors in an organ where those neighbors are common in reference tissue. *Parallels* estimates both changes from the same organ-specific baseline at the same visit. Matched analyses use patients represented in all three contexts.
- **Patient membership.** *Contrasts* averages eligible sections within each patient and level. The subject table records which observations contributed and why others were excluded. *Replication* applies the fixed plan to a second cohort and excludes identifiers already present in discovery from the validation comparison.

## What changes when each patient counts once?

In the [Xenium breast cancer section](docs/verification.md#single-section-benchmark), 671 of 4,948 CD8 T cells lay within 30 µm of an invasive tumor cell. Those 671 cells accounted for 3,133 directed edges. Counting edges measures the abundance of nearby pairs. Counting sources with a neighbor measures how widely proximity extends through the CD8 population.

The [two-cohort Visium analysis](docs/verification.md#patient-level-benchmark) asks a different question. We compared the fraction of T-marker-rich spots with a B-marker-rich neighbor within 105 µm between tumors above and at or below the cohort median collagen-to-epithelial expression index. These observations represent multicellular capture areas.

![In Xenium, 13.56 percent of CD8 T cells had a tumor neighbor within 30 micrometers. The Visium discovery estimate depends on the unit of weighting. The two patient-level intervals include zero.](docs/figures/estimates.png)

*Figure 2. Spatial scale and patient weighting in public breast cancer data.* **a** One section contained 118,752 annotated centroids. The filled point marks 30 µm. An independent calculation reproduced all 400 ordered cell-type counts and all four radius measurements. **b** The three calculations use the same 4,329 source spots. Pooling spots and weighting sections equally are sensitivity calculations from the exported measurements. XinPing reports the patient-weighted estimate. **c** Points show the upper minus lower index group difference in percentage points (pp). Bars show 95% patient bootstrap intervals. [Vector figure](docs/figures/estimates.svg) · [Group summaries](docs/benchmarks/visium-groups.csv) · [Contrasts](docs/benchmarks/visium-contrasts.csv)

The two discovery groups each contained 11 patients. In the upper group, every patient supplied two sections. Its mean therefore stayed at 36.30% when the unit of weighting changed from section to patient. The lower group contributed 21 sections. Giving the patient with one section the same weight as the other ten shifted the group mean from 31.59% to 30.59%. **The entire change from the section-weighted to the patient-weighted contrast arose in the lower group.**

We fixed the discovery comparison before adding the 10 external patients. The external estimate was −3.88 percentage points. Both intervals included zero and the direction differed between cohorts. The saved plan and patient tables allow the reader to examine that result under the original definition of proximity.

## Use XinPing

1. **Open the workbench.** Extract the [Windows package](https://github.com/caoqianglab/XinPing/releases/download/v1.0.3/XinPing-1.0.3-Windows.zip) and double-click **Start XinPing.cmd**, or open **XinPing.html** in Chrome or Microsoft Edge. The single HTML file contains the application. It runs locally without an installer, account or server.
2. **Choose a starting point.** Select **Explore example** for a simulated study. In the first section, 33 of 81 CD8 T cells have a myeloid neighbor within 40 µm. For your own measurements, choose **Import data** and provide an annotated CSV or TSV with `x`, `y` and `type`. Give every image a distinct `section` and every patient a stable `subject`. Confirm the coordinate units and select **Spatial capture spots** for multicellular assays.
3. **Examine the tissue.** Choose a source, neighbor and radius in micrometers. Select **Apply** and click a point to inspect its neighbors. Use **Draw** to outline a region. Open **Neighborhoods** to examine compartments, enrichment and the radius profile.
4. **Specify the comparison.** Use **Parallels** to inspect a shared reference. In **Contrasts**, vary one of organ, tissue context or time while holding the other two fixed. Check the order of A and B, choose the paired or independent design and inspect the subject table.
5. **Evaluate a second cohort.** Under **Replication**, choose **Fix plan** and save the discovery study before **Add validation data**. With a joint input file, use **Fix plan & reveal**. Editing a plan after viewing validation results marks subsequent comparisons as exploratory.
6. **Keep the analysis.** Under **Save & export**, choose **Study file** to reopen the project later. **Analysis package** supplies the printable report, CSV tables, vector figures and settings. A study file includes all mapped observations, including held-out data. Use pseudonymous identifiers and review exports before sharing.

| Research task | Documentation |
| --- | --- |
| Prepare a table and check calibration | [CSV template](templates/cells.csv) · [Input guide](docs/guide.md#prepare-a-study) |
| Interpret contact, distance and enrichment | [Spatial measurements](docs/statistics.md) · [Xenium radius table](docs/benchmarks/xenium.csv) |
| Compare tumor and inflammatory tissue | [Shared anatomical references](docs/parallels.md) |
| Trace a contrast to individual patients | [Weighting and eligibility](docs/comparison.md) · [Export guide](docs/guide.md#save-and-share) |
| Reproduce the calculations | [Data sources, marker definitions and verification](docs/verification.md) · [Version 1.0.3 and checksums](https://github.com/caoqianglab/XinPing/releases/tag/v1.0.3) |

## License and citation

XinPing is distributed under the [MIT License](LICENSE). Commercial use, modification and redistribution are permitted. Copies or substantial portions of the software must retain the copyright and permission notices. The public spatial datasets described in [Computational verification](docs/verification.md) retain their original terms.

If you use XinPing in research, we welcome a citation to the version you used. Citation is voluntary. [Citation metadata](CITATION.cff) is available for reference managers.

> caoqianglab. (2026). *XinPing* (Version 1.0.3) [Computer software]. GitHub. https://github.com/caoqianglab/XinPing/releases/tag/v1.0.3
