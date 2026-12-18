# Spec: Speed

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

With the large data set loaded:

- Each screen shows its data within 500 ms of being opened.
- Search, sort, filter and page changes show their results within 300 ms.
- The top bar's search shows its results within 300 ms of a key press.
- A card dropped on the board updates the figures within 100 ms.
- Every API call answers within 200 ms.

The speed tests measure each of these and fail if a measurement goes over its limit. The browser's times run from the click, key press or mouse release to the first frame painted with the result. Each screen is opened from a fresh page with nothing loaded, so its time includes fetching its data. Every request carries a token, and checking it is part of each time.

These limits hold on the developer's computer, where the tests measure them, with a local database and the stand-in for Supabase Auth. On Render, each request also crosses the internet and goes on to Supabase, and the first visit after the service has slept takes about a minute ([Render](deploy.md#render)).
