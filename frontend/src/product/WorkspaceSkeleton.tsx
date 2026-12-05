type Layout = "home" | "learn" | "research" | "intention" | "benchmarks" | "execution";

export function WorkspaceSkeleton({ layout, label }: {layout:Layout; label:string}) {
  return <section className="route-loading" data-destination={layout} role="status" aria-label={label}>
    <span>{label}</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/>
  </section>;
}
