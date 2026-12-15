import { useState } from "react";
import v2 from "../../../benchmarks/reports/phase15-final-semantic-v2.json";
import v3 from "../../../benchmarks/reports/phase15-final-contractual-v3.json";
import v4 from "../../../benchmarks/reports/phase15-final-bounded-v4.json";
import ablations from "../../../benchmarks/reports/phase15-final-ablations-v1.json";
import supplement from "../../../benchmarks/reports/phase15-final-supplement-v1.json";
import explicitLimits from "../../../benchmarks/reports/phase15-final-explicit-limits-v2.json";
import supplementalResources from "../../../audit/phase15/performance/final-supplement-v1.json";
import { saveFile } from "./graphExport";

const reports = { "semantic-v2": v2, "contractual-v3": v3, "bounded-v4": v4 } as const;
const modes = { examples: "Guided", code_only: "Code-only" } as const;
const fields = {
  top1: "Top-ranked held-out recovery", top3: "Held-out recovery in top three",
  pool_recall: "Candidate recall on held-out inputs", any_supplied: "Any candidate passed supplied tests",
  top1_exact: "Top-ranked exact repair", pool_exact: "Exact repair in pool",
  abstained: "Defect abstention", false_alert: "Correct-control alerts",
} as const;
const policies = { top_one: "Top one", top_three: "Top three", unique_only: "Only a unique candidate" } as const;
const ablationFields = { held_out: "Held-out recovery", exact: "Exact repair",
  defect_abstention: "Defect abstention", control_alert: "Correct-control alerts" } as const;
type Pair = { experimental: number; shipped: number; pairs: number; experimental_only: number; shipped_only: number;
  exact_paired_p: number; wilson_95: { experimental: number[]; shipped: number[] } };
const ratio = (n: number, total: number) => `${n}/${total}`;
const recordedRatio = (n: number, total: number) => total ? ratio(n, total) : "unavailable";
const interval = (bounds: number[]) => bounds.map(n => `${(n * 100).toFixed(1)}%`).join(" to ");

function pairedCells(row: Pair) {
  return <><td>{ratio(row.experimental, row.pairs)} ({interval(row.wilson_95.experimental)})</td>
    <td>{ratio(row.shipped, row.pairs)} ({interval(row.wilson_95.shipped)})</td>
    <td>{row.experimental_only} / {row.shipped_only}</td><td>{row.exact_paired_p}</td></>;
}

function csvPaths(value: unknown, path = "", rows: string[] = []) {
  if (value && typeof value === "object") {
    for (const [key, member] of Object.entries(value)) csvPaths(member, `${path}/${key}`, rows);
  } else {
    const quote = (cell: string) => `"${cell.replaceAll('"', '""')}"`;
    rows.push(`${quote(path)},${quote(JSON.stringify(value))}`);
  }
  return rows;
}

export function FinalBenchmarkReports({ onBack }: { onBack: () => void }) {
  const [profile, setProfile] = useState<keyof typeof reports>("semantic-v2");
  const report = reports[profile];
  const details = ablations.profiles[profile];
  const additional = supplement.profiles[profile];
  const measured = supplementalResources[profile];
  const explicit = explicitLimits.profiles[profile];
  const payload = { version: 3, explicit_limits: { version: explicitLimits.version, scope: explicitLimits.scope, ...explicit }, report, ablation_scope: ablations.scope, comparison: details,
    supplement: { version: supplement.version, training: supplement.training,
      authored_training_candidates: supplement.authored_training_candidates, step_budget: supplement.step_budget,
      resource_scope: supplement.resource_scope, status_scope: supplement.status_scope,
      results: additional, performance: measured } };
  function download(kind: "json" | "csv") {
    const file = kind === "json" ? JSON.stringify(payload, null, 2) : ["path,json_value", ...csvPaths(payload)].join("\r\n");
    saveFile(new Blob([file], {type: kind === "json" ? "application/json" : "text/csv"}), `intentforge-final-${profile}.${kind}`);
  }

  return <section className="research-dashboard" aria-label="Final frozen comparisons">
    <h3>Final frozen comparisons</h3>
    <div className="action-row">
      <button type="button" onClick={onBack}>Back to benchmark explorer</button>
      <label>Final cohort <select value={profile} onChange={event => setProfile(event.target.value as keyof typeof reports)}>
        {Object.keys(reports).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <button type="button" onClick={() => download("json")}>Export final JSON</button>
      <button type="button" onClick={() => download("csv")}>Export final CSV</button>
      <button type="button" onClick={() => window.print()}>Print final report</button>
    </div>
    <h4>{profile} versus profile 13</h4>
    <p>{report.denominators.defects} defects and {report.denominators.controls} matched controls.
      {" "}Independent adaptation review {report.independent_adaptation_review}. Promotion {report.promotion.eligible ? "eligible" : "criteria unmet"}.</p>
    <p>Held-out agreement covers finite test inputs. An exact repair matches the recorded reference.
      {" "}Wilson intervals describe each rate. The two-sided exact paired test uses the discordant cases.</p>
    {(Object.keys(modes) as (keyof typeof modes)[]).map(mode => {
      const evidence = report.evidence[mode];
      const outcomes = new Map<string, number>();
      for (const status of evidence.experimental_outcomes) outcomes.set(status, (outcomes.get(status) ?? 0) + 1);
      return <section key={mode}>
        <h4>{modes[mode]} evidence</h4>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`${modes[mode]} final metrics`}>
          <table aria-label={`${modes[mode]} final metrics`}><thead><tr><th>Metric</th><th>Experimental (95% CI)</th>
            <th>Profile 13 (95% CI)</th><th>Experimental only / 13 only</th><th>Paired p</th></tr></thead>
            <tbody>{(Object.keys(fields) as (keyof typeof fields)[]).filter(key => mode !== "code_only" || key !== "any_supplied")
              .map(key => <tr key={key}><th scope="row">{fields[key]}</th>{pairedCells(evidence[key])}</tr>)}</tbody>
          </table>
        </div>
        <p>Experimental defect outcomes · {[...outcomes].map(([status, count]) => `${status.replaceAll("_", " ")} ${count}`).join(" · ")}</p>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`${modes[mode]} families`}>
          <table aria-label={`${modes[mode]} families`}><thead><tr><th>Family</th><th>Experimental recovery</th>
            <th>Profile 13 recovery</th><th>Experimental alerts</th><th>Profile 13 alerts</th></tr></thead>
            <tbody>{Object.entries(details.families[mode]).map(([family, row]) =>
              <tr key={family}><th scope="row">{family}</th><td>{ratio(row.top1.experimental, row.top1.pairs)}</td>
                <td>{ratio(row.top1.shipped, row.top1.pairs)}</td><td>{ratio(row.false_alert.experimental, row.false_alert.pairs)}</td>
                <td>{ratio(row.false_alert.shipped, row.false_alert.pairs)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={`${modes[mode]} recommendation ablations`}>
          <table aria-label={`${modes[mode]} recommendation ablations`}><thead><tr><th>Policy and outcome</th>
            <th>Experimental (95% CI)</th><th>Profile 13 (95% CI)</th><th>Experimental only / 13 only</th><th>Paired p</th></tr></thead>
            <tbody>{(Object.keys(policies) as (keyof typeof policies)[]).flatMap(policy =>
              (Object.keys(ablationFields) as (keyof typeof ablationFields)[]).map(metric =>
                <tr key={`${policy}/${metric}`}><th scope="row">{policies[policy]} · {ablationFields[metric]}</th>
                  {pairedCells(details.evidence[mode][policy][metric])}</tr>))}</tbody>
          </table>
        </div>
      </section>;
    })}
    <h4>Independent ranking replay</h4>
    <p>{supplement.training}. The ranking replay uses only complete, ID-matched archived candidate pools.
      {" "}Empty pools count as abstentions. Paired tests compare each rule with archived deterministic order.</p>
    {(Object.keys(modes) as (keyof typeof modes)[]).map(mode => {
      const {summary, step_budget} = additional.modes[mode];
      return <section key={mode}>
        <h5>{modes[mode]} supplementary comparison</h5>
        <p>{summary.matched_defects}/{report.denominators.defects} defect pools and {summary.matched_controls}/{report.denominators.controls} control pools matched the archive.</p>
        <div className="table-scroll" role="region" aria-label={`${modes[mode]} rankers`} tabIndex={0}>
          <table aria-label={`${modes[mode]} rankers`}><thead><tr><th>Ranking</th><th>Top one (95% CI)</th>
            <th>Top three</th><th>Recall</th><th>Top exact</th><th>Abstained</th><th>Control alerts</th><th>Paired p</th></tr></thead>
            <tbody>{Object.entries(summary.rankers).map(([name, row]) =>
              <tr key={name}><th scope="row">{name.replaceAll("_", " ")}</th>
                <td>{recordedRatio(row.top1, summary.matched_defects)} {row.paired_top1 && `(${interval(row.paired_top1.wilson_95.experimental)})`}</td>
                <td>{recordedRatio(row.top3, summary.matched_defects)}</td><td>{recordedRatio(row.pool_recall, summary.matched_defects)}</td>
                <td>{recordedRatio(row.top1_exact, summary.matched_defects)}</td><td>{recordedRatio(row.abstained, summary.matched_defects)}</td>
                <td>{recordedRatio(row.false_alert, summary.matched_controls)}</td><td>{row.paired_top1?.exact_paired_p ?? "unavailable"}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="table-scroll" role="region" aria-label={`${modes[mode]} supplementary resources`} tabIndex={0}>
          <table aria-label={`${modes[mode]} supplementary resources`}><thead><tr><th>Profile</th><th>Calls</th>
            <th>Wall median / p95 (ms)</th><th>CPU median / p95 (ms)</th><th>Generation outcomes</th>
            <th>Held-out outcomes at {supplement.step_budget} steps</th></tr></thead>
            <tbody>{Object.entries(measured[mode]).map(([name, row]) => {
              const limits = (step_budget as Record<string, Record<string, number>>)[name];
              const counts = (values: Record<string, number>) => Object.entries(values).map(([key, count]) =>
                `${key.toLowerCase().replaceAll("_", " ")} ${count}`).join(" · ");
              return <tr key={name}><th scope="row">{name}</th><td>{row.wall.n}</td>
                <td>{row.wall.median_ms} / {row.wall.p95_ms}</td><td>{row.cpu.median_ms} / {row.cpu.p95_ms}</td>
                <td>{counts(row.generation_statuses)}</td><td>{counts(limits)}</td></tr>;
            })}</tbody>
          </table>
        </div>
      </section>;
    })}
    <h4>Explicit contract replay</h4>
    <p>{explicitLimits.scope}</p>
    <p>{explicit.contracts.length}/{report.denominators.defects} pairs have a contract replay.
      {" "}{Object.values(explicit.excluded).filter(reason => reason === "no_shared_single_return_target").length} pairs lack
      a shared single return target. The remaining pairs lack a registered single-expression contract.</p>
    <div role="region" className="table-scroll" aria-label="Explicit contract results" tabIndex={0}>
      <table aria-label="Explicit contract results"><thead><tr><th>Source</th><th>Profile</th><th>Outcome</th>
        <th>Held-out recovery</th><th>Exact repair</th><th>Control alert</th></tr></thead>
        {explicit.contracts.map(contract => <tbody key={contract.case}>
          <tr><th colSpan={6} scope="rowgroup">{contract.case} · <code>{contract.expression}</code><br/>
            {contract.rationale}. {contract.supplied} supplied inputs, {contract.held} held out.</th></tr>
          {contract.rows.map(row => <tr key={`${row.side}/${row.engine}`}><th scope="row">{row.side}</th><td>{row.engine}</td>
            <td>{row.status.replaceAll("_", " ")}</td>
            <td>{row.metrics ? (row.metrics.top1 ? "Yes" : "No") : "Unavailable"}</td>
            <td>{row.metrics ? (row.metrics.top1_exact ? "Yes" : "No") : "Unavailable"}</td>
            <td>{row.metrics && row.side === "control" ? (row.metrics.false_alert ? "Yes" : "No") : "—"}</td></tr>)}
        </tbody>)}
      </table>
    </div>
    <h4>Observed analysis limits</h4>
    <p>Each count is the number of calls reporting that event. Calls can encounter more than one limit.
      {" "}Verification limits are measured separately in the step-budget column above.</p>
    <div role="region" className="table-scroll" aria-label="Observed analysis limits" tabIndex={0}>
      <table aria-label="Observed analysis limits"><thead><tr><th>Evidence</th><th>Profile</th><th>Calls</th><th>Reported limits</th></tr></thead>
        <tbody>{(Object.keys(modes) as (keyof typeof modes)[]).flatMap(mode =>
          Object.entries(explicit.limits[mode]).map(([engine, observed]) =>
            <tr key={`${mode}/${engine}`}><th scope="row">{modes[mode]}</th><td>{engine}</td><td>{observed.calls}</td>
              <td>{Object.entries(observed.events).map(([event, count]) =>
                `${event.replace("/", " · ").replaceAll("_", " ")} ${count}`).join(" · ") || "None reported"}</td></tr>))}
        </tbody>
      </table>
    </div>
    <p>{supplement.resource_scope} {supplement.status_scope}</p>
    <h4>Performance</h4>
    <p>{report.performance.scope}. {details.memory_scope}. Traced allocation excludes total process memory.</p>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Final performance">
      <table aria-label="Final performance"><thead><tr><th>Profile</th><th>Runs</th><th>Median wall ms</th><th>p95 wall ms</th>
        <th>Median case CPU ms</th><th>Max traced Python bytes</th></tr></thead><tbody>
        {Object.entries(report.performance.by_profile).map(([key, row]) => {
          const resource = (details.resources as Record<string, {median_case_cpu_ms: number; max_peak_traced_python_bytes: number}>)[key];
          return <tr key={key}><th scope="row">{key}</th><td>{row.n}</td><td>{row.median_ms}</td><td>{row.p95_ms}</td>
            <td>{resource.median_case_cpu_ms}</td><td>{resource.max_peak_traced_python_bytes}</td></tr>;
        })}
      </tbody></table>
    </div>
    <p>Guided original-source mismatches · {recordedRatio(details.original_supplied.defects.confirmed_mismatches, details.original_supplied.defects.recorded)}
      {" "} defects and {recordedRatio(details.original_supplied.controls.confirmed_mismatches, details.original_supplied.controls.recorded)}
      {" "}controls with recorded verdicts.</p>
    <p>{ablations.scope} Supplementary measurements use the already exposed cohorts.
      {" "}{report.promotion.historical_regression_evidence} {report.promotion.approval_evidence}</p>
  </section>;
}
