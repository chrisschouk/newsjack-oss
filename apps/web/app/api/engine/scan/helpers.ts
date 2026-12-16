// Pure, side-effect-free helpers for the engine scan route. Kept in a separate
// module (not route.ts) because Next.js route files may only export HTTP method
// handlers + route config — exporting other symbols from route.ts breaks the
// generated route types. These are unit-tested in route.test.ts.

// Summary sanitising is shared with the stories UI, so it lives in lib/. Re-exported
// here so the scan route and its tests keep a single import site.
export { decodeHTMLEntities, stripHtml, cleanSummary } from '@/lib/summary'
