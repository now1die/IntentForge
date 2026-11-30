# Deployment and rollback

Use the existing Vite and FastAPI architecture. The configuration serves static Vite assets and rewrites the supported workspace and compatibility paths. API requests remain same-origin with the mounted FastAPI application. Leave the public gateway disabled and Ollama unset or disabled. Provide exact origins only if a separate frontend origin is intentionally configured. Full C capability depends on a supported isolated Clang installation.

The maintainer runs the preview and verifies the exact revision after authorization. Build with `npm --prefix frontend ci` and `npm --prefix frontend run build`. Test with `python -m scripts.phase15_smoke <analysis-only-base-url>` and the online/offline commands in the browser workflow. The smoke checks all seven entry paths, health, good and bad Mini-C, a guided candidate and disabled execution. Confirm provider bundle and duration budgets in the preview project.

Keep the last accepted hosting revision and environment settings. To roll back, reselect that known deployment and repeat the smoke suite. For a Git rollback, revert the merged Phase 15 merge commit through review and rerun CI. For private worker rollback, rebuild the worker from the same application revision and restart its supervisor.

The PR includes local evidence and a release plan. Hosted access approval, provider limits and an actual hosted deployment check remain pending. Release publication, tagging and merging each require the maintainer's decision.
