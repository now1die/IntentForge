# Research dashboard

Research Lab → Benchmarks opens the dashboard. Compare profiles within the same dataset, evidence mode and cohort. Use the family and profile filters, select the chart metric and inspect an unsuccessful case. Opening a case in Intention uses the normal editor replacement confirmation. Browse Phase 12 ablations separately from Phase 13 historical comparison and the Phase 15 external diagnostic and documented pilot replays.

The authored development data and the Guava, SymPy and Boltons documented extensions each have their own dataset selector entry. Choose an extension, semantic v2 and a failed case to inspect its original source and outcome. V2 reported an unsupported structure on the SymPy case and no compatible edit on the Boltons case. Use Tab to focus the source panel and arrow keys to scroll on a narrow screen. The dataset header reports native/adapted input fidelity separately from the defect recovery denominator. [Evaluation](phase15_independent_evaluation.md) · [Benchmark walkthrough](../audit/phase15/animations/11-semantic-research.mp4)

The tab uses recorded corpus results and versioned reports. Precision is based on emitted suggestions, and recall is based on the relevant observed-fault rows. The table also shows exact recovery, false alerts and abstentions. Metrics with missing denominators are marked unavailable. The datasets do not establish calibrated probabilities.

Export the filtered rows and summaries as JSON, summary metrics as CSV, or the current chart as SVG and PNG. Print uses the benchmark view and active filters. The dashboard and expanded datasets load on demand.

Grouped charts show precision alongside candidate recall, or exact alongside behavioral recovery. Control alerts use clean controls as their denominator. Abstention uses all selected rows. With one profile selected, group by defect family to inspect its individual denominators. The JSON export includes the active chart grouping and values. Print identifies the frozen report and the active evidence mode, cohort, family and profiles.

The MicroPython timer is available as its own frozen dataset. It has one fresh v3 defect and one clean control, with zero recoveries across compared profiles. The Phase 12 ablation table identifies each enabled and disabled component. The contractual v3 authored ablations distinguish full versus single-site search from the effect of removing semantic context features on the same candidate pool. [Frozen MicroPython report](../benchmarks/reports/phase15-documented-tick-difference-v3.json)
