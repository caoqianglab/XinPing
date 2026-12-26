# XinPing | A guide to spatial comparisons

A single lymphocyte can be close to several cells of a second population. Each of those cells may, in turn, share the same lymphocyte as its nearest neighbor. The fraction of cells with a neighbor therefore depends on which population supplies the denominator. XinPing carries that choice from the tissue map to the comparison between patients.

[Start with four points](#start-with-four-points) · [Prepare a study](#prepare-a-study) · [Read a tissue map](#read-a-tissue-map) · [Compare patients](#compare-patients) · [Evaluate a second cohort](#evaluate-a-second-cohort) · [Save and share](#save-and-share)

## Start with four points

Extract the Windows package and open **XinPing.html** in a current desktop release of Chrome or Microsoft Edge. **Start XinPing.cmd** opens the same page in the default browser. The application runs locally and starts with an empty workspace.

Select **Import data**, expand **Paste a table**, copy the five lines below and choose **Map columns**. These are simulated positions in micrometers.

```csv
id,x,y,type,xinping_simulated
T1,0,0,T,true
T2,20,0,T,true
B1,3,4,B,true
B2,0,4,B,true
```

1. Set **Coordinate units** to **Micrometers** and **Initial radius** to **5**. Choose **Open tissue map**.
2. Select **T** as the source and **B** as the neighbor. Set **Permutations** to **Off** for this calculation and choose **Apply**.
3. Click **T1**. Its two B neighbors lie 5 and 4 µm away. The first lies exactly on the boundary. T2 has no B neighbor within the disk.
4. Use the double arrow between the two selectors to reverse the pair. Read the new denominator, then open **Neighborhoods** to inspect the edge count.

| Source → neighbor | Sources with a neighbor | Directed edges | Median distance to nearest target |
| --- | ---: | ---: | ---: |
| T → B | 1 of 2 (50%) | 2 | 10.7 µm |
| B → T | 2 of 2 (100%) | 2 | 4.5 µm |

The same two edges connect the populations in both directions. Each B cell is near T1, so all B cells meet the criterion. The median for T → B includes the distance from T2 to its closest B cell, even though that distance exceeds the chosen radius. The [spatial methods](statistics.md) derive the expected count and the enrichment statistic.

For an example with repeated observations, select the application name to return to the start page and choose **Explore example**. Save any study you wish to keep before replacing it. XinPing generates 88 simulated sections on request. Of these, 48 belong to Discovery and 40 to Validation. The first section contains 504 cells. At 40 µm, 33 of 81 CD8 T cells have a myeloid neighbor, accounting for 63 directed edges.

## Prepare a study

Start from an annotated table with one row per cell centroid or multicellular capture spot. Complete image segmentation, expression processing and label assignment upstream. Retain the annotation rules and assay resolution with the study records. For a Visium measurement, a T-rich spot describes the composition of a capture area. Its coordinates locate the center of that area.

Download the [CSV header](../templates/cells.csv) or select **CSV header** from **Import data**. Use UTF-8 CSV or TSV with a header row and a decimal point in numeric values. The three required columns are `x`, `y` and `type`. The other columns determine which comparisons are possible.

| Field | How to assign it |
| --- | --- |
| `x`, `y` | Enter finite coordinates in one frame and one unit. The map follows image coordinates with Y increasing downward. |
| `type` | Supply one label per point. Match spelling and case across sections and cohorts. |
| `section` | Give each distinct image or field a unique name across the entire study. One file without a mapped section column represents one field. |
| `id` | Give each observation a unique ID within its section. Stable IDs preserve the order used for permutation testing. The importer generates IDs from the row order when this column is absent. |
| `subject` | Use a pseudonym that stays with the same person across specimens, visits and files. This field enables comparisons across subjects. |
| `organ`, `context`, `time` | Identify the anatomical site, tissue state and visit. To compare one of these, keep the other two fixed. |
| `cohort` | Use `Discovery` for developing the comparison and `Validation` for evaluating the fixed plan. A new study needs at least one Discovery section. |
| `zone` | Assign the compartment of each point, for example core, margin or adjacent tissue. |

An individual section has one subject, organ, tissue context, time point and cohort. The compartment can vary within it. The importer skips entirely blank optional columns and checks partially filled columns. If several slides use the same local field numbers, create a unique section label such as `Slide03_Field07`. A label such as `NA` cannot identify a patient. For section-level measurements without subject IDs, leave the subject field unmapped and keep all sections in Discovery.

### Review the mapping

Choose **Import data** and select or drop the file. In **Map your columns**, enter a study name, record the source under **Data provenance** and check each selected heading. The preview displays up to three Discovery rows. For multicellular measurements choose **Spatial capture spots**. Keep single-cell and spot measurements in separate studies.

| Original coordinates | Conversion to micrometers |
| --- | --- |
| Nanometers | Multiply by 0.001 |
| Micrometers | Retain the recorded value |
| Millimeters | Multiply by 1,000 |
| Pixels | Enter the calibrated micrometers per pixel for the image |

The pixel conversion uses one scale for both axes. If the axes have different physical scales, convert them separately to micrometers before import. Use either local coordinates for both axes within separate fields or global coordinates for both axes in a known common frame. Confirm the units after changing the mapping. The radius always uses micrometers.

The table reader accepts files up to 60 MiB and 512 columns. A study can contain up to 150,000 observations, 5,000 sections, 128 distinct labels and 1,000 compartments. For a dense sample, review the [computational limits](statistics.md#computation-and-safeguards) before selecting the radius.

## Read a tissue map

Select **Tissue section**, **Source cell** or **Source spot**, and **Neighbor**. Set the radius and choose **Apply**. The default radius of 40 µm is a starting value. A physically meaningful choice depends on the optical resolution, size of the measured objects and biological distance of interest. Use **Discard edits** to return to the last calculation.

- Drag to pan, scroll to zoom and click a point to examine its neighbors. **Selected types only** and the population buttons change the display. Every observation in the section remains available to the calculation.
- Choose **Draw** to outline a region. Both endpoints must lie inside or on its boundary. XinPing keeps one outline per section. Drawing again replaces it and **Clear** removes it. Regional measurements leave the whole-section contrast unchanged.
- Open **Neighborhoods**. Read source labels down the rows and neighbor labels across the columns. Selecting a matrix tile changes the pair across sections until the plan is fixed. The curve evaluates half, one, one and a half, and twice the applied radius.
- In the compartment table, the source determines the compartment. A neighbor may lie across its boundary. This is useful at a tumor margin where the two populations occupy adjacent compartments.

**Contact fraction** counts each eligible source once. **Nearest target distance** reports the median over all sources. **Contact enrichment** compares the number of directed edges with its expectation under random label assignment at the observed positions. A zero fraction means the pair was present and no source met the distance criterion. A dash indicates an unavailable estimate, for example when the section lacks the target population.

Choose 99, 499 or 999 permutations for a within-section edge-count test. The **Adjusted q** value covers testable sections for the selected pair and radius within each cohort. This is a different question from the difference between patients. With **Off**, XinPing retains the descriptive measurements.

## Compare tissue contexts

In **Parallels**, choose a common time point and three distinct entries for reference, tumor and inflammatory tissue. Select the outcome and subject design. **Matched triples** retains people with usable measurements in all three contexts. **Independent** excludes people recorded in several selected contexts within that organ and visit.

Each organ supplies its own reference mean. The two plotted shifts are tumor minus reference and inflammation minus reference. For example, two positive shifts in nearest distance indicate greater separation in both contexts. The two comparisons share a reference, so agreement in direction is descriptive. The [three-context methods](parallels.md) explain how to read incomplete groups and exclusions.

## Compare patients

The map focuses on one section. **Contrasts** uses every eligible whole section in the selected Discovery stratum. Choose **Compare by**, specify both fixed characteristics and inspect the order of **Group A** and **Group B**. Then choose **Outcome** and **Subjects**.

| Scientific comparison | Compare by | Hold fixed | Subject design |
| --- | --- | --- | --- |
| Earlier and later samples from the same people | Time point | Organ and tissue context | Paired |
| Two tissue contexts sampled from separate participants | Tissue context | Organ and time point | Independent |
| Two organs sampled from the same people | Organ | Tissue context and time point | Paired |

XinPing first averages usable sections within each person and level. It then gives each eligible person the same weight. A paired estimate averages individual changes. An independent estimate subtracts the mean in A from the mean in B. In both cases a difference of 0.08 in a contact fraction appears as **+8 percentage points**.

Expand the subject table to inspect usable and available sections for each level. Open **Section ledger** and select a section name to return to its map. The leave-one-out range shows how far the estimate moves when each subject is omitted in turn. The 95% interval uses 2,000 bootstrap samples and requires five complete pairs or five subjects per independent group. The [comparison methods](comparison.md) give the thresholds, randomization scheme and exact order of exclusions.

## Evaluate a second cohort

1. Estimate the intended comparison in Discovery. Open **Replication** and read back the source, neighbor, radius, metric, A and B levels, fixed characteristics and study design.
2. If the second cohort is stored separately, choose **Fix plan**. Save the Discovery study and analysis package. Then choose **Add validation data** and map the external file. Use consistent labeling, spatial scales and patient identifiers across files.
3. If the initial table included both cohorts, choose **Fix plan & reveal**. The second cohort enters the display under the same plan.
4. Read the group sizes, contrasts, intervals and subject tables side by side. Examine the source records for shared enrollment and specimen reuse. An ID recorded anywhere in Discovery is excluded from the Validation subject comparison. A warning identifies identical labeled maps of at least 20 observations across cohorts.
5. Save a new study and package for the combined analysis. If you choose **Edit plan** after viewing Validation, subsequent comparisons carry an exploratory designation.

To add more Discovery sections, select the study name and choose **Add sections** before fixing the plan. When subject IDs are present, appended files without a mapped cohort column default to Validation. Explicitly select Discovery for a Discovery append. A fixed plan accepts Validation sections. To introduce subject IDs into a section-only study, start a new import containing all sections with their stable subject IDs.

## Save and share

Choose the study name to record assay details, calibration, annotation criteria and sample selection in **Study notes**. Apply pending edits and use **Save & export**. The browser controls the download location. Save before closing the tab.

| Selection | File and use |
| --- | --- |
| **Study file** | Open the downloaded `.study.json` with **Open study** to resume the analysis. It includes the mapped observations, settings, notes, outlines and any unrevealed Validation data. |
| **Analysis package** | Extract the ZIP and open `methods.html`. The archive includes summary tables, settings and vector figures for the visible analysis. |
| **Research report** | Open the standalone HTML offline. Use the browser print dialog to save a PDF. |
| **Tissue map** | The SVG contains the complete active section, its legend and region outline. |
| **Section results** | A CSV gives the selected pair across all visible sections. |
| **Mapped coordinates** | A CSV preserves visible centroids in micrometers with harmonized metadata. |

For a patient-level finding, begin with `contrasts.csv`, trace the contributing means in `donors.csv` and examine all inclusion decisions in `eligibility.csv`. Use `sections.csv` for the underlying measurements. The active section contributes `matrix.csv`, `curve.csv` and `zones.csv`. The displayed edge list in `links.csv` can contain up to 2,000 links. Use the section table for the full count. Regional measurements and vertices appear in `region.csv` and `region_vertices.csv`. Read `settings.json` for the applied parameters. The study file is the input for **Open study**.

XinPing reads earlier 1.0.x study files and their mapped CSV metadata. It writes the `xinping_` fields for observation unit, prior reveal, spreadsheet escaping and simulation status. Keep these columns intact when reimporting a mapped table. Preserve identifiers as text to retain leading zeros. If a project with repeated labels would exceed the 150 MiB JSON limit, XinPing stores those labels in a shared table. A warning appears if the result still exceeds the limit.

Project files are unencrypted. Use pseudonyms and review identifiers, notes and cohort content before sharing any export.

[Computational verification](verification.md) · [Return to XinPing](../README.md)
