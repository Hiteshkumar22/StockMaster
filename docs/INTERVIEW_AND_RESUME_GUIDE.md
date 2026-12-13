# StockMaster — Resume Content & Interview Preparation Guide

## 1. Resume Assets

### Resume Project Heading
**StockMaster – Real-Time Inventory Management System | HTML, CSS, JavaScript, React.js, Python Flask, MongoDB, REST APIs**

### Resume-Ready Project Description
Built **StockMaster**, a full-stack, multi-tenant cloud inventory management platform enabling retail stores and warehouses to track SKUs, process atomic stock movements, manage supplier purchase orders, generate Code128 barcodes, and export CSV/PDF valuation reports using React.js, Python Flask, and MongoDB Atlas.

### Four Impactful Resume Bullet Points
- Engineered a responsive **React.js + Vite** single-page application using custom CSS Grid/Flexbox, Context API state management, debounced search hooks, and custom interactive SVG charts with Light/Dark theming.
- Designed a modular **Python Flask** REST API (`50+` endpoints across `11` blueprints) enforcing `bcrypt` password hashing, `HS256` JWT authentication, NoSQL operator sanitization, and backend role-based access control (`Admin`, `Manager`, `Employee`).
- Implemented concurrency-safe inventory mutations using **MongoDB Atlas** atomic conditional updates (`$gte` quantity guards), multi-document transactions, idempotency keys, and compare-and-swap purchase order receipts to prevent negative stock and duplicate transactions.
- Built a serverless-compatible near-real-time synchronization layer combining immediate post-mutation updates with visibility-aware API polling, automated low-stock alerts, barcode lookup, and downloadable CSV/PDF analytical reports.

### GitHub Repository Description
`Full-stack real-time cloud inventory management system built with React.js, Vite, Custom CSS, Python Flask, and MongoDB Atlas — featuring RBAC security, atomic stock updates, purchase orders, barcode scanning, smart alerts, and PDF/CSV reporting.`

---

## 2. Behavioral & Project Explanation Answers (Matching Actual Code)

1. **Tell me about your project:** StockMaster is a cloud-based multi-tenant inventory management web app built with React + Vite on the frontend, Python Flask REST APIs on the backend, and MongoDB Atlas as the cloud database. It covers 13 end-to-end modules from landing page and JWT RBAC authentication to atomic stock-in/out, purchase orders, barcode scanning, smart alerts, and 9 downloadable CSV/PDF reports.
2. **Why did you choose this project?** Real-world inventory systems test critical engineering problems beyond simple CRUD—concurrent stock updates, preventing negative inventory, idempotency, multi-role security, and real-time dashboard synchronization.
3. **Why did you use React?** React's component architecture, hooks (`useState`, `useEffect`, `useContext`, custom hooks like `useDebounce` and `usePolling`), and React Router let me build a fast, modular SPA where dashboard cards, modals, tables, and charts reuse clean UI primitives.
4. **Why did you use Flask?** Flask is lightweight, explicit, and modular via Blueprints (`auth_bp`, `product_bp`, `inventory_bp`, etc.). It pairs cleanly with PyMongo and deploys easily on Vercel Python serverless functions.
5. **Why did you choose MongoDB?** Inventory records, variable purchase order line items, and flexible audit log metadata map naturally to JSON-like BSON documents, while MongoDB Atlas provides a free 3-node replica set supporting atomic operations and multi-document ACID transactions.
6. **How does your frontend communicate with your backend?** Through a centralized `apiRequest()` wrapper around the Fetch API (`frontend/src/services/api.js`) that attaches `Authorization: Bearer <token>`, parses JSON, and maps backend error codes to user-friendly toast messages.
7. **How does your inventory update automatically?** After every successful mutation, `SyncContext.notifyMutation()` increments `syncVersion` so subscribed pages refresh immediately. Simultaneously, `usePolling` checks `/api/dashboard/sync-state` every 8 seconds when the browser tab is visible to sync changes made in other tabs or sessions—fully compatible with Vercel serverless functions.
8. **How do you prevent negative stock?** In `backend/services/inventory_service.py`, stock-out executes an atomic conditional `find_one_and_update` requiring `quantity: {"$gte": qty}` inside a MongoDB transaction. Even if two requests arrive simultaneously, MongoDB serializes document writes and rejects the second request with `409 INSUFFICIENT_STOCK`.
9. **How did you secure your application?** Passwords are salted and hashed with `bcrypt`; sessions use signed `HS256` JWTs; every route checks `g.business_id` for tenant isolation; `@require_roles` enforces RBAC on the server; `reject_nosql_operators()` blocks `$` operator keys; regex inputs are escaped; and secrets stay in environment variables.
10. **What challenges did you face?** Designing real-time updates without persistent WebSockets on Vercel serverless functions, preventing double-crediting when receiving purchase orders twice, and generating scannable barcodes without requiring paid hardware.
11. **How did you deploy your website?** Configured a unified `vercel.json` that builds `frontend/dist` via Vite, routes `/api/*` to `api/index.py` (Flask), routes SPA paths to `index.html`, and connects via `MONGO_URI` to MongoDB Atlas M0.
12. **What improvements can be made in the future?** Multi-warehouse stock transfers, scheduled email digests, automated supplier reorder emails, and camera-based mobile barcode scanning.
13. **What was your individual contribution?** Designed and built the full stack: MongoDB schema & indexes, 11 Flask blueprints, atomic inventory & PO services, custom CSS design system, all 13 React modules, automated Pytest suite, and documentation.

---

## 3. Comprehensive Technical Interview Bank (155 Questions & Answers)

### HTML5 (12 Q&A)
1. **What is semantic HTML?** Tags like `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, and `<footer>` convey meaning to browsers, screen readers, and SEO crawlers rather than generic `<div>` tags.
2. **Why use `<label htmlFor="...">` in forms?** Clicking the label focuses the input and lets screen readers announce the field name accurately.
3. **Difference between `<div>` and `<section>`?** `<div>` is a neutral styling container; `<section>` represents a thematic grouping of content (like Features or Benefits on StockMaster's landing page).
4. **What does `<!doctype html>` do?** Tells the browser to render in standards mode rather than legacy quirks mode.
5. **What are `aria-label`, `aria-modal`, and `aria-live`?** Accessibility attributes used in StockMaster's modals (`role="dialog" aria-modal="true"`) and toast container (`aria-live="polite"`) so assistive technologies announce updates.
6. **Difference between `<button type="button">` and `<button type="submit">`?** `type="submit"` submits the enclosing `<form>`; `type="button"` prevents accidental form submission on toolbar/icon buttons.
7. **Why use `autocomplete="email"` and `type="password"`?** Enables browser password managers, mobile keyboards (`@` key), and masks sensitive input.
8. **What is `<svg>` and why use it for barcodes and charts?** Scalable Vector Graphics render resolution-independent shapes in the DOM without pixelation at any zoom level or print DPI.
9. **How do `defer` and `type="module"` scripts load?** `<script type="module">` (used by Vite in `index.html`) loads asynchronously and executes after HTML parsing finishes.
10. **What is the viewport meta tag?** `<meta name="viewport" content="width=device-width, initial-scale=1.0">` ensures responsive CSS media queries match the device screen width on mobile.
11. **Why avoid skipping heading levels (`h1` -> `h3`)?** Logical heading hierarchy helps keyboard and screen-reader users navigate page structure cleanly.
12. **How does `required` / `min` / `step` HTML5 validation help?** Provides instant native browser constraints before JavaScript or Flask API validation runs.

### CSS3 (15 Q&A)
13. **What are CSS Custom Properties (`--var`)?** Reusable variables defined in `:root` and overridden under `[data-theme="dark"]` to power StockMaster's instant Light/Dark theme switch.
14. **Difference between CSS Flexbox and CSS Grid?** Flexbox excels at 1D alignment (navbar items, toolbars, button rows); CSS Grid excels at 2D layouts (`.grid-4`, `.form-grid`, `.auth-page`).
15. **What does `box-sizing: border-box` do?** Includes padding and border inside an element's declared width/height, preventing unexpected horizontal overflow.
16. **Explain `position: sticky` vs `position: fixed`.** `sticky` (`topbar`, `landing-nav`) scrolls until hitting a threshold then sticks inside its parent; `fixed` (`sidebar`, `toast-container`) stays pinned relative to the viewport.
17. **What is `clamp()` in CSS?** `clamp(2.1rem, 4vw, 3.1rem)` fluidly scales hero typography between a minimum and maximum size across screen widths.
18. **How does `@media print` work in StockMaster?** Hides `.sidebar`, `.topbar`, and `.no-print` controls so printed reports and barcode labels render cleanly on paper/PDF.
19. **Difference between `rem` and `em`?** `rem` scales relative to the root `<html>` font size; `em` scales relative to the current element's font size.
20. **Why use `:focus-visible` instead of removing outlines?** Shows clear keyboard focus rings for accessibility while avoiding noisy outlines on mouse clicks.
21. **How does `tabular-nums` help financial tables?** `font-variant-numeric: tabular-nums` gives every digit equal width so prices and quantities align vertically down table columns.
22. **Explain CSS specificity order.** Inline styles > ID selectors > Class/Attribute/Pseudo-class selectors > Element selectors.
23. **How are skeleton loading shimmers built in pure CSS?** Using a `linear-gradient` background wider than the element (`200%`) animated with `@keyframes` shifting `background-position`.
24. **What is `minmax(0, 1fr)` in CSS Grid?** Prevents long content inside grid tracks from expanding a column past its equal fraction and breaking responsiveness.
25. **Difference between `display: none` and `visibility: hidden`?** `display: none` removes the element from layout flow; `visibility: hidden` hides it visually while reserving its space.
26. **What is `backdrop-filter: blur()`?** Applies a frosted-glass blur behind translucent sticky headers and modal backdrops.
27. **How do you make wide data tables responsive on mobile?** Wrapping `<table>` in `.table-wrap { overflow-x: auto; }` allows horizontal scrolling inside the card without breaking page layout.

### JavaScript ES6+ (18 Q&A)
28. **Difference between `let`, `const`, and `var`?** `let` and `const` are block-scoped and stay in the Temporal Dead Zone before declaration; `var` is function-scoped and hoisted as `undefined`.
29. **What is a Closure?** A function retaining access to its lexical outer scope even after the outer function returns (used in `useDebounce` and `usePolling` callbacks).
30. **Explain Event Loop, Call Stack, and Microtask Queue.** Synchronous code runs on the Call Stack; Promise `.then()` / `await` callbacks run in the Microtask Queue before the next macrotask (`setTimeout`) renders.
31. **How does `async/await` work?** Syntactic sugar over Promises that pauses execution inside an `async` function until the awaited Promise settles, allowing `try/catch` error handling.
32. **What is `Promise.all()` and where is it used in StockMaster?** Runs independent `fetch` calls concurrently (e.g., loading transactions, valuation, and products in `InventoryPage`) and resolves when all succeed.
33. **Difference between `==` and `===`?** `===` checks strict value and type equality without implicit type coercion.
34. **What is Optional Chaining (`?.`) and Nullish Coalescing (`??`)?** `?.` safely accesses nested properties without `TypeError`; `??` falls back only on `null` or `undefined` (preserving `0` or `""`).
35. **Explain `Array.prototype.map`, `filter`, and `reduce`.** Immutable higher-order methods used to transform rows (`map`), filter lists (`filter`), and sum purchase order totals (`reduce`).
36. **What is Destructuring and the Spread operator (`...`)?** Cleanly extracts object/array values (`const { user, login } = useAuth()`) and creates immutable state copies (`{ ...prev, [field]: val }`).
37. **Explain Debouncing vs Throttling.** Debouncing waits until input pauses for N ms (`useDebounce` on search inputs); throttling limits execution to at most once per N ms.
38. **What is `AbortController` / cleanup in async effects?** Cancels pending timers/listeners when a component unmounts to prevent memory leaks.
39. **Difference between `localStorage` and `sessionStorage`?** `localStorage` persists across browser restarts (used for JWT & theme); `sessionStorage` clears when the tab closes.
40. **How does `fetch()` handle HTTP 4xx/5xx responses?** `fetch()` only rejects on network failure—it resolves on 404/409/500, so `apiRequest()` explicitly checks `if (!response.ok)` and throws `ApiClientError`.
41. **What is `URLSearchParams`?** Safely encodes query string filters (`search`, `page`, `category_id`) without manual string concatenation bugs.
42. **How do ES Modules (`import`/`export`) work?** Static compile-time module links enabling Vite tree-shaking of unused code.
43. **What is Event Bubbling?** Events propagate from the target element up to ancestors; checking `e.target === e.currentTarget` lets modal backdrops close only on outside clicks.
44. **What is `crypto.randomUUID()`?** Browser Web Crypto API generating collision-resistant UUIDs for StockMaster's `idempotency_key`.
45. **Shallow copy vs Deep copy?** `{ ...obj }` copies top-level references; nested objects share references unless cloned via `structuredClone()`.

### React.js (22 Q&A)
46. **What is JSX?** JavaScript syntax extension compiled by Vite/Babel into `React.createElement` calls returning Virtual DOM nodes.
47. **How does React's Virtual DOM & reconciliation work?** React diffs the previous and next Virtual DOM trees (using `key` props on lists) and applies minimal real DOM updates.
48. **Why should you never use array index as `key` on mutable lists?** Reordering/deleting items shifts indexes and causes React to reuse wrong component state; StockMaster uses MongoDB `id`.
49. **Explain `useState` and functional state updates.** `setCount(prev => prev + 1)` reads the latest state safely inside async closures.
50. **How does `useEffect` and its dependency array work?** Runs side effects after render whenever listed dependencies change; returning a cleanup function clears intervals/listeners.
51. **Why use `useCallback` in `AuthContext` and pages?** Memoizes function references so `useEffect` hooks depending on them don't re-fire unnecessarily on every render.
52. **What is `useRef` used for in StockMaster?** Stores mutable values without triggering re-renders (`lastVersionRef`, `savedCallback`) and accesses DOM elements (`svgRef` for `JsBarcode`, `inputRef` for scanner focus).
53. **Explain Context API (`useContext`) and its trade-offs.** Shares global state (`AuthContext`, `SyncContext`, `ThemeContext`, `ToastContext`) without prop drilling; splitting contexts prevents unrelated consumers from re-rendering.
54. **Why build Custom Hooks (`useDebounce`, `usePolling`, `useConfirm`)?** Extracts reusable stateful logic out of UI components, keeping pages concise and testable.
55. **Controlled vs Uncontrolled inputs?** Controlled inputs bind `value` and `onChange` to React state for instant validation; uncontrolled inputs read DOM `ref` values on submit.
56. **How does React Router `ProtectedRoute` work?** Checks `loading` and `isAuthenticated` from `AuthContext`; redirects unauthenticated users to `/login` while preserving `location` state.
57. **What is Conditional Rendering?** Rendering skeletons while `loading`, empty states when `length === 0`, and Admin/Manager action buttons only when `hasRole(...)` is true.
58. **Why wrap root app in `<StrictMode>`?** Development-only check that double-invokes effects/renders to catch missing cleanups and impure state logic early.
59. **How do you prevent stale closures in `setInterval`?** Store the latest callback in a `useRef` (`usePolling.js`) so the interval always executes fresh state logic.
60. **What are React Error Boundaries vs async try/catch?** Error Boundaries catch render-phase exceptions; `try/catch` handles event-handler and `fetch` errors.
61. **How does lifting state up work?** Moving shared state (like `syncVersion` or modal confirmation state) to a common ancestor lets sibling components stay synchronized.
62. **What causes infinite re-render loops in `useEffect`?** Updating a state variable inside `useEffect` that is also in its dependency array without guards.
63. **How do you optimize large React tables?** Server-side pagination (`page`, `limit`), debounced search queries, and lightweight row components.
64. **What is `children` prop composition?** Passing arbitrary JSX inside `<AppLayout>{children}</AppLayout>` or `<Modal>{children}</Modal>` for reusable wrappers.
65. **How does `NavLink` differ from `Link` in React Router?** `NavLink` exposes `isActive` so Sidebar highlights the active module automatically.
66. **Why return `new Promise` in `useConfirm`?** Allows clean `const ok = await confirm(...)` imperative usage inside async delete/archive handlers.
67. **How does client-side PDF export work in `pdfExport.js`?** Uses `jsPDF` and `jspdf-autotable` to convert live report JSON rows into a formatted downloadable PDF in the browser.

### REST APIs & JSON (14 Q&A)
68. **What makes an API RESTful?** Stateless client-server communication over HTTP using resource nouns (`/api/products`), standard verbs, and status codes.
69. **Difference between `PUT`, `PATCH`, and `POST`?** `POST` creates a new resource/action (`201`); `PUT` replaces/updates a resource; `PATCH` applies partial updates.
70. **Explain HTTP status codes used in StockMaster.** `200` OK, `201` Created, `400` Validation Error, `401` Unauthorized (bad/expired token), `403` Forbidden (RBAC denied), `404` Not Found, `405` Method Not Allowed, `409` Conflict (duplicate SKU/insufficient stock/already received PO), `500`/`503` Server/DB Error.
71. **What is Idempotency?** Repeating the same request produces the same result without side effects (`idempotency_key` on stock movements; atomic PO `pending -> received` transition).
72. **What is CORS and why is it needed?** Browsers block cross-origin requests unless the server sends `Access-Control-Allow-Origin`; Flask-Cors configures allowed origins and headers.
73. **What is a CORS Preflight (`OPTIONS`) request?** Sent automatically by browsers before `POST`/`PUT`/`DELETE` with custom `Authorization` or `Content-Type: application/json` headers.
74. **Why is JSON the standard API format?** Lightweight, human-readable, language-independent text serialization natively parsed by JavaScript and Python.
75. **How do you serialize MongoDB `ObjectId` and `datetime` to JSON?** Python's `json` cannot serialize BSON types directly; `serializers.py` converts `ObjectId` to `str` and `datetime` to UTC ISO-8601 strings.
76. **Stateless vs Stateful APIs?** Stateless APIs carry auth inside every request (`Authorization: Bearer <JWT>`), essential for Vercel serverless scaling.
77. **Query parameters vs Path parameters?** Path params identify a specific resource (`/api/products/:id`); query params filter/paginate collections (`/api/products?page=2&status=active`).
78. **Why return structured error JSON (`{ error, code, details }`)?** Lets frontend display friendly messages and handle specific codes (`INSUFFICIENT_STOCK`, `TOKEN_EXPIRED`) cleanly.
79. **How do CSV downloads work over REST?** Backend writes rows via `csv.DictWriter` and returns `mimetype="text/csv"` with `Content-Disposition: attachment`.
80. **Why never put sensitive data in URL query parameters?** URLs are logged in browser history, proxies, and server logs; credentials belong in `POST` JSON bodies over HTTPS.
81. **What is `405 Method Not Allowed`?** Returned when a client sends e.g. `GET` to a `POST`-only endpoint, handled cleanly by `@app.errorhandler(405)`.

### Python Flask (14 Q&A)
82. **What is Flask and WSGI?** Flask is a micro web framework built on Werkzeug WSGI (Web Server Gateway Interface) translating HTTP requests into Python function calls.
83. **Why use Flask Blueprints?** Blueprints (`auth_bp`, `product_bp`, etc.) organize 50+ routes into modular files instead of one monolithic `app.py`.
84. **What is the Application Factory pattern (`create_app()`)?** Encapsulates app creation, CORS, blueprints, and error handlers so tests and Vercel can instantiate clean app instances.
85. **How does Flask's `g` object work?** `flask.g` is a request-scoped namespace storing `g.current_user` and `g.business_id` safely per request without leaking across concurrent requests.
86. **How do Python decorators power `@require_auth` and `@require_roles`?** Higher-order functions wrapping route handlers via `@wraps(fn)` to run JWT/RBAC checks before the route executes.
87. **Difference between `request.get_json(silent=True)` and `request.json`?** `silent=True` returns `None` instead of raising a 400 HTML error on empty/malformed bodies, allowing clean JSON validation.
88. **How do centralized `@app.errorhandler` hooks work?** Catch `ApiError`, `PyMongoError`, `404`, `405`, and unexpected `Exception`s to return consistent JSON without leaking stack traces.
89. **Why use `python-dotenv`?** Loads `.env` variables locally into `os.environ` without committing secrets to Git.
90. **How does `api/index.py` connect Flask to Vercel?** Adds repo root to `sys.path` and exports the `app` WSGI object expected by Vercel's Python runtime.
91. **What is `gunicorn` in `requirements.txt`?** Production WSGI server for running Flask with multiple worker processes on traditional Linux hosts if deployed outside Vercel.
92. **Why avoid heavy global initialization on import?** In serverless environments, slow imports increase cold-start latency.
93. **How does `request.args` differ from `request.get_json()`?** `request.args` reads URL query parameters (`?page=1`); `request.get_json()` parses the JSON request body.
94. **Why convert `ObjectId` with `parse_object_id` before querying?** Invalid 24-hex IDs raise `InvalidId` in PyMongo; validating upfront returns a clean `400 INVALID_ID` response.
95. **How are passwords verified safely in Flask?** `bcrypt.checkpw()` performs constant-time hash comparison against the stored salted bcrypt digest.

### MongoDB & MongoDB Atlas (16 Q&A)
96. **SQL vs MongoDB (NoSQL) trade-offs?** MongoDB stores flexible BSON documents with embedded arrays (like PO line items) and horizontal scaling, while relational SQL enforces rigid table joins.
97. **What is BSON and `ObjectId`?** Binary JSON supporting rich types (`ObjectId`, `datetime`, `int64`); `ObjectId` is a 12-byte unique identifier embedding a 4-byte timestamp.
98. **Why use compound indexes starting with `business_id`?** Every multi-tenant query filters by `business_id`, so `{ business_id: 1, sku_upper: 1 }` scopes both uniqueness and fast index scans per business.
99. **What is a Partial Index (`partialFilterExpression`)?** Indexes only documents matching a condition—used on `idempotency_key` and `barcode` so multiple empty/null values don't collide.
100. **How does `find_one_and_update` prevent race conditions?** Executes a find + predicate check (`quantity >= qty` or `status == "pending"`) + update atomically in one server-side lock, returning the post-update document.
101. **Do MongoDB multi-document transactions work on Atlas Free Tier?** Yes—MongoDB Atlas M0 runs a 3-node replica set, enabling `client.start_session()` and `session.start_transaction()`.
102. **What is connection pooling in PyMongo (`maxPoolSize`)?** Reuses open TLS sockets across warm serverless invocations instead of paying TCP+TLS+SCRAM handshake costs on every request.
103. **How do you prevent NoSQL injection in MongoDB?** Reject any incoming JSON key starting with `$` (`$ne`, `$gt`, `$where`), enforce scalar types, and escape regex metacharacters (`re.escape`).
104. **Why store both `category_id` and `category_name` (controlled denormalization)?** Eliminates `$lookup` joins on every product table render while updating `category_name` in bulk when a category is renamed.
105. **What is `DuplicateKeyError`?** Raised by MongoDB (`E11000`) when inserting a duplicate unique index value; StockMaster catches it to return `409 Conflict`.
106. **What are MongoDB Atlas M0 limits?** 512 MB storage, 500 concurrent connections, 100 ops/sec, 10 GB in/out per 7-day window, and 3-node replica set.
107. **Why use `$expr` in low-stock queries?** `$expr` allows comparing two fields in the same document (`$lte: ["$quantity", "$min_stock_level"]`).
108. **What does `retryWrites=true` in `MONGO_URI` do?** Automatically retries transient primary-election write errors once on replica sets.
109. **How does `upsert=True` with `$setOnInsert` work?** Updates existing settings or inserts defaults atomically in one command.
110. **What is `mongomock` and why use it in tests?** In-memory Python mock implementing PyMongo's API so automated CI tests run fast and deterministically offline.
111. **Why include `created_at` UTC timestamps on every document?** Ensures timezone-neutral sorting, date-range reporting, and audit accuracy across regions.

### Vite, Git/GitHub & Vercel Hosting (15 Q&A)
112. **How does Vite differ from Create React App (Webpack)?** Vite serves native ES modules during dev (instant HMR) and bundles production assets with Rollup/esbuild.
113. **How does `vite.config.js` proxy solve local CORS?** Forwards `/api/*` from `localhost:5173` to `127.0.0.1:5000` so dev requests appear same-origin.
114. **Why must `VITE_` prefix client env variables?** Vite only exposes `VITE_*` vars to browser bundles, preventing accidental leakage of backend `MONGO_URI` or `JWT_SECRET`.
115. **Git `merge` vs `rebase`?** `merge` preserves full branch history via a merge commit; `rebase` replays commits linearly onto the target branch.
116. **What belongs in `.gitignore`?** `.env`, `node_modules/`, `dist/`, `__pycache__/`, `.venv/`, and local logs/zips so secrets and build artifacts stay out of GitHub.
117. **What is a Vercel Serverless Function?** On-demand stateless compute handler (`api/index.py`) that runs per HTTP request and scales down to zero when idle.
118. **Why does React Router need a rewrite rule in `vercel.json`?** Refreshing `/products` requests a static file `/products` on the CDN; rewriting non-API paths to `/index.html` lets React Router resolve the route.
119. **What are Vercel Hobby limits to design around?** 500 MB function bundle limit (`excludeFiles` strips `tests/**` and `node_modules/**`), 15s `maxDuration`, 4.5 MB body limit, and read-only runtime disk.
120. **Why can't persistent WebSockets run on standard Vercel Serverless Functions?** Functions terminate after returning HTTP responses; visibility-aware polling + post-mutation sync fits serverless cleanly.
121. **What is a Cold Start?** Extra latency on the first serverless invocation after idle time while Python imports Flask and initializes the MongoDB TLS pool.
122. **How do you debug a 405 error on Vercel?** Check that `vercel.json` routes `/api/(.*)` to `/api/index.py` (not `/index.html`, which rejects `POST` with 405!).
123. **Difference between `git reset --soft`, `--mixed`, and `--hard`?** `--soft` keeps staged changes; `--mixed` unstages them; `--hard` discards working tree changes.
124. **What is `npm run build` output (`frontend/dist`)?** Minified, hashed static JS/CSS/HTML assets ready for CDN caching.
125. **Why pin package versions in `requirements.txt`?** Guarantees reproducible builds across local dev, CI, and Vercel deployment.
126. **How do you verify deployment health after pushing?** Call `/api/health` to confirm Flask boots and `ping` to MongoDB Atlas returns `"connected"`.

### Security, Performance, Architecture & Debugging Scenarios (29 Q&A)
127. **Why hash passwords with `bcrypt` instead of SHA-256?** `bcrypt` includes a unique random salt and adjustable work factor (cost 12), resisting rainbow tables and GPU brute-force attacks.
128. **Why enforce RBAC on the backend even though the UI hides Admin buttons?** Anyone can inspect frontend JS or send `curl`/`Postman` requests directly to `/api/*`; only backend decorators (`@require_roles`) enforce real security.
129. **How is multi-tenant data isolation guaranteed?** `g.business_id` comes exclusively from the server-verified JWT (never trusted from request body) and is included in every MongoDB filter.
130. **What happens if a user tries to stock-out 50 units when only 10 exist?** Atomic `find_one_and_update` matches `quantity >= 50` -> returns `None` -> API throws `409 INSUFFICIENT_STOCK`; stock stays 10.
131. **Two managers click "Receive PO" at the exact same millisecond—what happens?** `find_one_and_update` checks `status == "pending"` and sets `"received"` atomically. Only one succeeds; the second receives `409 PO_ALREADY_PROCESSED`.
132. **A user double-clicks "Submit Stock-Out" due to slow Wi-Fi—what happens?** Both requests share the same `idempotency_key`; the unique index on `(business_id, idempotency_key)` blocks the second insert with `409 DUPLICATE_TRANSACTION`.
133. **How do you prevent deleting a category that still has products?** `delete_category` counts `db.products` referencing `category_id`; if `> 0`, returns `409 CATEGORY_IN_USE`.
134. **Why archive products/suppliers instead of hard-deleting them?** Preserves historical accuracy in `inventory_transactions`, `purchase_orders`, and `audit_logs`.
135. **How does `excludeFiles` in `vercel.json` improve performance?** Prevents `tests/`, `docs/`, and `frontend/node_modules/` from inflating the Python serverless function bundle.
136. **How does visibility-aware polling save MongoDB Atlas M0 quota?** Pausing `setInterval` when `document.visibilityState !== 'visible'` avoids wasting network transfer and serverless invocations on background tabs.
137. **Scenario: A barcode scanner enters `890100100001` and submits immediately. Why?** Hardware keyboard-wedge scanners type characters rapidly and send an `Enter` keystroke, triggering `<form onSubmit>`.
138. **Scenario: Browser camera barcode scanning fails on HTTP localhost or desktop—why?** `navigator.mediaDevices.getUserMedia` requires HTTPS and a camera; keyboard-wedge + manual lookup works everywhere reliably.
139. **Debugging: Products page shows `401 TOKEN_EXPIRED`. How does the app recover?** `AuthContext` clears stale token on `401` during boot and `ProtectedRoute` redirects cleanly to `/login`.
140. **Debugging: `POST /api/products` returns `409 DUPLICATE_SKU`. Why?** Compound unique index `(business_id, sku_upper)` caught an existing SKU in the same workspace.
141. **Debugging: Atlas connection fails on Vercel with `ServerSelectionTimeoutError`.** Check `0.0.0.0/0` Network Access in Atlas, URL-encoded password characters, and `MONGO_URI` env var spelling.
142. **Debugging: A newly created user's theme resets on refresh.** `ThemeContext` persists to `localStorage`, and `AuthContext.refreshMe()` syncs `settings.theme` from MongoDB on login/reload.
143. **How do you prevent ReDoS (Regex Denial of Service) in search?** `escape_regex()` escapes user search strings with `re.escape()` before passing them to `$regex`.
144. **Why strip `password_hash` inside `serialize_doc()`?** Defense-in-depth guarantees password hashes can never accidentally leak in any API response.
145. **How does `audit_logs` handle compliance?** Every state-changing action writes an immutable record containing `user_id`, `user_name`, `user_role`, `action`, `entity_id`, `summary`, and UTC timestamp.
146. **Why compute Purchase Order `total_amount` on the backend?** Clients can tamper with browser requests; the server fetches authoritative product `purchase_price` / validates `unit_cost` and computes `line_total` and `total_amount`.
147. **How does `ProductsPage` handle sorting securely?** Maps `sort_by` against an explicit `allowed_sorts` dictionary whitelist rather than trusting arbitrary client field names.
148. **Why cap pagination `limit` at `100` in Flask?** Prevents memory exhaustion or accidental full-collection dumps from `?limit=999999`.
149. **How does StockMaster's demo mode stay safe for recruiters?** Demo accounts live under a dedicated `is_demo: true` business ID, cannot affect real users' businesses, and have password-change locked (`DEMO_PROTECTED`) plus an Admin Reset button.
150. **What happens when stock rises back above `min_stock_level`?** `sync_product_alerts()` automatically marks open `low_stock`, `out_of_stock`, and `restock_required` alerts as `is_resolved: true`.
151. **Why use `Number()` and finite checks in `validate_number`?** Rejects `NaN`, `Infinity`, booleans (`isinstance(value, bool)` since `bool` subclasses `int` in Python!), and negative quantities.
152. **Explain `isinstance(True, int)` in Python!** In Python, `bool` inherits from `int`, so `int(True) == 1`; `validate_number` explicitly rejects `bool` to prevent malformed JSON booleans from becoming stock quantities.
153. **How do `csv.DictWriter` and `jsPDF` complement each other?** CSV streams lightweight raw data from Flask for Excel/BI tools, while `jsPDF` formats styled, branded multi-page PDF tables directly in the browser.
154. **What is the difference between `sync_version` polling and fetching the full dashboard every 8s?** `/api/dashboard/sync-state` returns ~100 bytes; the heavy `/api/dashboard` aggregation only runs when `sync_version` actually changed!
155. **How would you scale StockMaster beyond Vercel Hobby?** Move Flask to Gunicorn workers behind a load balancer, upgrade Atlas to M10+ dedicated cluster, and add Redis pub/sub + WebSockets if sub-second multi-user push is required.

### Smart Retail, POS Billing, B2B Marketplace & Direct UPI QR (15 Q&A)
156. **How does `MarketplacePage.jsx` split a multi-supplier cart cleanly?** It reduces cart items by `supplier_business_id` in React for preview and the Flask `/api/purchase-orders/b2b` endpoint atomically splits and reserves stock per supplier inside a MongoDB transaction.
157. **How does StockMaster prevent overselling when two shopkeepers order the last units from a supplier?** `find_one_and_update` checks `available_quantity >= qty`, decrements `available_quantity`, and increments `reserved_quantity` atomically.
158. **What happens to reserved supplier stock if the supplier rejects or the shopkeeper cancels?** Reserved units are atomically returned (`$inc: { available_quantity: +qty, reserved_quantity: -qty }`).
159. **How does Weighted Average Cost (WAC) work on delivery receipt?** `new_cost = ((old_qty * old_cost) + (recv_qty * wholesale_price)) / (old_qty + recv_qty)`, preserving accurate cost valuation across price changes.
160. **Why freeze `selling_price` and `cost_price_at_sale` inside `sales.items`?** So updating a product's retail or purchase price later never retroactively corrupts past customer bills or historical Gross Profit.
161. **How does `UpiQrCard.jsx` generate scannable UPI QR codes without a paid gateway?** Backend encodes `upi://pay?pa=<merchant_upi>&pn=<name>&am=<amount>&cu=INR&tn=<ref>`, and the frontend renders it via `qrcode` (`QRCode.toDataURL`) directly to the merchant's account.
162. **Why does StockMaster require manual confirmation for UPI & Card POS payments?** Without a paid bank webhook/gateway, opening or scanning a UPI QR cannot verify settlement; requiring explicit cashier/owner verification prevents unpaid orders from being marked paid.
163. **How do Demo accounts avoid real UPI transfers?** Both `/api/pos/upi-qr-payload` and `/api/purchase-orders/:id/upi-qr` inspect `business.is_demo` and emit a `DEMO-SIMULATED-UPI://` non-payable string with a prominent simulated badge.
164. **How do `@media print` rules print only the 58mm/80mm/A4 receipt?** `global.css` hides `.sidebar`, `.topbar`, `.modal-header`, `.modal-footer`, and `.no-print` under `@media print`, leaving only `.receipt-print-area` styled to exact millimeter widths.
165. **Why is reprinting a saved bill safe for inventory?** `BillsPage.jsx` fetches read-only `sales` documents (`GET /api/pos/sales/:id`) and passes them to `PrintableReceipt`; it never calls `POST /api/pos/sales`.
166. **How are Gross Profit and Estimated Net Profit calculated?** `Gross Profit = Sales Revenue - COGS`; `Estimated Net Profit = Gross Profit - Recorded Expenses`.
167. **How does employee onboarding enforce least privilege?** Owners generate 8-character invite codes (`POST /api/auth/invitations`); `/api/auth/join-shop` explicitly restricts assigned roles to `Employee` or `Manager`, never `Admin`.
168. **How does `LanguageContext` support English and Hindi cleanly?** Stores `lang` (`en` / `hi`) in React Context + `localStorage` and provides a `t(key)` lookup used across sidebar navigation and labels.
169. **How do `ProtectedRoute` `businessType` guards separate Shopkeeper and Supplier portals?** If a Supplier navigates to `/pos` or a Shopkeeper navigates to `/supplier`, `ProtectedRoute` redirects them to their respective portal root (`/supplier` or `/dashboard`) while Flask enforces `@require_business_type`.
170. **Why use `maxHeight: calc(100vh - 92px)` with `overflow-y: auto` on the sticky POS cart?** Ensures the Complete Sale button stays reachable on standard 1366x768 and 1440x900 retail screens even with long item lists.
