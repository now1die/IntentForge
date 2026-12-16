# Deployment and rollback

Use the existing Vite and FastAPI architecture. The configuration serves static Vite assets and rewrites the supported workspace and compatibility paths. API requests remain same-origin with the mounted FastAPI application. Leave the public gateway disabled and Ollama unset or disabled. Provide exact origins only if a separate frontend origin is intentionally configured. Full C capability depends on a supported isolated Clang installation.

## Authorized Vercel preview

The maintainer authorizes the specific team, project and review commit before creating a hosted preview. Use a clean checkout of the authorized commit at the repository root. In the approved project, use the repository root as the Root Directory, Node 24 for the Vite build, and the Python version from `.python-version`. The checked-in `vercel.json` supplies the build, output directory and rewrites. In project settings, verify the Preview environment uses `INTENTFORGE_VM_GATEWAY=disabled` and `OLLAMA_ENABLED=false`. Leave `INTENTFORGE_VM_SOCKET` and `VITE_API_BASE_URL` unset. Enable authentication for the deployment while verifying it.

```sh
git rev-parse HEAD
: "${VERCEL_SCOPE:?Set the approved Vercel scope slug}"
: "${VERCEL_PROJECT:?Set the approved existing Vercel project name}"
vercel project inspect "$VERCEL_PROJECT" --scope "$VERCEL_SCOPE"
vercel link --yes --project "$VERCEL_PROJECT" --scope "$VERCEL_SCOPE"
vercel pull --yes --environment=preview --scope "$VERCEL_SCOPE"
vercel build --scope "$VERCEL_SCOPE"
du -sh .vercel/output
preview_url=$(vercel deploy --prebuilt --scope "$VERCEL_SCOPE")
vercel inspect "$preview_url" --wait
vercel inspect "$preview_url" --logs
```

Record the commit, deployment URL and plan, plus the actual dependency and function sizes, configured memory and duration, and warm and cold request durations for the smoke suite. Compare them with the limits reported for that project. Check `/api/v1/c-analysis/capability` and record the supported analysis state. Where the project lacks an isolated Clang installation, the UI must report Full C analysis as unavailable.

For a preview that permits direct requests, run `python -m scripts.phase15_smoke "$preview_url"`. On a protected preview, keep protection enabled and use the authenticated CLI for the same HTTP checks. Inspect the returned JSON for health, the valid and invalid compiler results, a real candidate and relation, disabled execution, and an empty original execution result.

```sh
for route in / /compiler /intention /research /learn /workbench /classic; do
  vercel curl "$route" --deployment "$preview_url" -- -fsS
done
vercel curl /api/health --deployment "$preview_url"
vercel curl /api/analyze --deployment "$preview_url" -- -H 'Content-Type: application/json' -d '{"code":"int f(){return 3;}"}'
vercel curl /api/analyze --deployment "$preview_url" -- -H 'Content-Type: application/json' -d '{"code":"int f(){return @;}"}'
vercel curl /api/v1/intention-analysis --deployment "$preview_url" -- -H 'Content-Type: application/json' -d '{"code":"int f(int a,int b){return a-b;}","engine_version":13,"mode":"examples","include_presentation":true,"requirement":{"function":"f","examples":[{"args":[5,3],"expected_return":8},{"args":[3,2],"expected_return":5}]}}'
vercel curl /api/v1/c-analysis/capability --deployment "$preview_url"
vercel curl /api/v1/behavioral-verification/capability --deployment "$preview_url"
vercel curl /api/v1/behavioral-verification --deployment "$preview_url" -- -H 'Content-Type: application/json' -d '{"source":"int f(int a,int b){return a-b;}","entry_point":"f","vectors":[{"arguments":[5,3],"expected":8}],"trace":true}'
```

Open the authorized preview in the signed-in browser and confirm that Monaco edits, analysis returns evidence, and the Intention workspace explains disabled execution. With the tab open, enable browser offline mode and confirm the editor stays usable and reports the lost connection. Reconnect and verify that analysis recovers.

Keep the last accepted hosting revision and environment settings. For an authorized preview drill, point a dedicated test alias back to the known-good deployment with `vercel alias set "$known_good_url" "$test_alias"`. Repeat the same smoke suite through that alias and record its selected deployment. For a separately authorized production rollback, use `vercel rollback "$known_good_url"` and verify the production origin. For a Git rollback, revert the merged Phase 15 commit through review and rerun CI. For private worker rollback, rebuild the worker from the same application revision and restart its supervisor.

The merged tree has local build and smoke evidence. Hosted access approval, provider limits and an actual hosted deployment check remain pending. Release publication, tagging and merging each require the maintainer's decision.
