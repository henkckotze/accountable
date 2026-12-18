# Spec: Speed

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

With the large data set loaded:

- Each screen shows its data within 500 ms of being opened.
- Search, sort, filter and page changes show their results within 300 ms.
- A card dropped on the board updates the figures within 100 ms.
- Every API call answers within 200 ms.

The speed tests measure each of these and fail if a measurement goes over its limit. The browser's times run from the click, key press or mouse release to the first frame painted with the result. Each screen is opened from a fresh page with nothing loaded, so its time includes fetching its data.
