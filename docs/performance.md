# Performance

How the app stays responsive while a reply streams, and the rules that keep it that way.

## Why this document exists

While the agent replied, expanding a **Reasoning disclosure** or **Tool run** made the whole app laggy: the **Transcript** scrolled on the native thread but the drawer, buttons and further taps stalled. Every streamed token ran synchronous controller work, re-rendered the whole app shell, re-lexed the whole reply's markdown and kept dozens of shimmer timelines alive. Every tap needs the JS thread, so taps queued behind that work.

The fix is a budget: **per-token work must be O(what changed), never O(thread), and must not wake React more than ~20 times a second.**

## How a token travels now

```
gateway event
  -> ChatController.onEvent            (transcript.applyEvent: touches only the live message/part)
  -> set(patch, paced)                 (snapshot is updated immediately; getSnapshot() never lags)
  -> NotifyThrottle                    (<= ~20 wake-ups/s, stretches to 3x the last streamed render's cost, <= 250 ms)
  -> useChatSelector slices            (only TranscriptPane sees the transcript)
  -> TranscriptRows / ChatRow(id)      (only the live row re-renders)
  -> MessageView blocks (memo)         (only the live block re-renders)
  -> Markdown (open block only)        (useDeferredValue so taps can interrupt it; parses the split's tokens)
  -> StreamingResponse                 (a stable beUI surface; its actions appear when the reply settles)
```

There is no separate per-token reveal layer. The text that arrives is the text that lays out; `StreamingResponse` keeps the response surface and its completion actions stable while the markdown block grows. Only a newly sent row (`message.sent`) gets beUI's mount pop.

Edge events (`message.start`, `message.complete`, `tool.start/complete`, errors, sends, navigation, anything that changes `running`, `cwd`, the queue or `loading`) notify synchronously.

## Rules

### Store and events (`controller.ts`, `transcript.ts`)
1. High-frequency events go through the paced path: add the event type to `PACED_EVENTS` and make sure it changes only the transcript or status. Anything touching `running`, `cwd`, the queue or `loading` must notify synchronously.
2. `getSnapshot()` is the source of truth and never lags; only the wake-up is paced. Do not rely on one notification per event, and do not add per-event side effects inside `set()`. `NotifyThrottle` samples render cost only on paced beats. An edge's render (a tool row mounting) is one-off and would stretch the first beats of the text after it.
3. Reducers return the same object when nothing changed; `updateTranscript` / `updateEntry` use identity to skip the write.
4. Transcript reducers touch only the live message and the changed part. Find messages from the tail, never `map`/`some`/`[...arr].reverse().find` over the list. Never mutate a `Part` or `ToolPart` after it enters state - replace it (caches below key on identity).
5. Derived values handed to React are memoised by input identity (see `currentModel()`).
6. Every timer has a `forget`/`dispose` path and an injectable clock.
7. A non-React subscriber to the controller (the attention center in `src/attention/center.ts`) runs on every wake-up, streamed ones included. Keep its work O(entries), cache per-chat derivations on the `requests` identity (`attentionOf`), and wake its own listeners only when its output changes.

### Subscriptions (`useChatSelector`, `chatSlices.ts`)
1. Never read the whole snapshot in a mounted component. No bare `useSyncExternalStore(controller.subscribe, controller.getSnapshot)`; use `useChatSelector(controller, selector, shallowEqual)` with a slice from `chatSlices.ts`.
2. Slices are flat objects of references with constant-time (or O(entries)) selectors. Only `TranscriptPane` selects the transcript; chrome uses `chatMeta` (booleans and identities, never `messages`).
3. Subscribe where you render. Heavy, rarely-shown regions (settings screens via `useSettings`) subscribe inside a child that mounts only when visible. Regions that toggle often instead stay mounted and hide in `<Activity mode="hidden">`: the drawer's content once first opened, and each of its tabs (`Drawer.tsx`). A hidden Activity keeps rows and views but drops effects, so each pane subscribes itself (`drawerSlices.ts`) and a hidden one holds no subscription; it catches up when shown. Everything passed into a hidden subtree must keep its identity (`drawerActions` in `SignedInApp.tsx`), or the parent's renders re-render it at idle priority. Context values carry no streaming state and are never inline objects. The shell's four root tabs use the same rule: the chat stays mounted in `<Activity>` so switching to Files/Settings and back keeps its scroll and subscriptions.
4. Rows are `memo` components keyed by id reading from `TranscriptRows`. No providers inside a row.
5. Per-token work is O(changed). Pair every incremental path with a test that counts touched messages (see `tests/transcript-rows.test.ts`).
6. Guard `setState` in `onLayout` / `onScroll` / `onContentSizeChange`: compare first, don't allocate, rAF-throttle.
7. Opening a drawer, sheet or overlay is one `setState`. Run data refreshes after that render, never inside the tap handler; the drawer's refreshes wait for its slide (`DRAWER_DURATION`).
8. A tap that closes the drawer and opens a chat commits the close first and opens the chat on the next frame (`closeThen`), so the slide runs on the UI thread while the new transcript mounts instead of starting after it.
9. A refetch keeps what did not change by identity: `reuseList` / `reuseRoster` (`selector.ts`, `roster.ts`) hand back the previous row objects and arrays, and stores skip a write that changes nothing (`sessionsFeed.ts`, `groups/model.ts`). Memoised rows then skip a refresh that brought nothing new. Slices read the lists, not their container, where a flag on it (`roster.loading`) flips each refresh.
10. A pull-to-refresh indicator belongs to the reader's pull only (`usePullRefresh`): a refresh the app started (a drawer opening) must not mount the header or hold `RefreshControl.refreshing`, or the list's content height changes under a scroll that is already moving. The header arms past an ordinary bounce and only folds away at the list's top.

### Transcript and scrolling (`TranscriptPane.tsx`, `message-scroller`)
1. **One follow authority.** beUI's `MessageScroller` owns following, the jump pill, the top fade and the new-message count. Never reintroduce `ScrollToBottomButton`, `TailFollow` or a second `scrollToEnd` caller. The scroller's `onContentSizeChange` is the only place that follows growth; `scrollToEnd` on its handle is for the pill.
2. A chat that opens mounts into a scroller keyed by the switch epoch, so it starts at the newest row. A draft's first send re-keying to its session must not remount the scroller (`useSwitchEpoch`).
3. The scroller is a `ScrollView`, not a virtualized list. The transcript loads at most `HISTORY_LIMIT` (120) messages per page and pages older history in with `ShowEarlier`; that is the current bound. If a long thread drops frames, add a FlatList-backed implementation **behind the same `MessageScroller` API** and keep one follow authority; never put the old hook back alongside it.
4. Rows are `ChatRow` memo components reading `TranscriptRows` by id. The scroller's children list is built in one map; do not add per-row providers or per-row state above the row.
5. `MessageGroup`/`Message`/`MessageBubble` are beUI. Mount `animateIn` only for `message.sent === true`; history, warm tails and reconnects mount plain. A remounted scroller must not replay every sent row as if it just arrived.
6. The top fade color is the chat surface (`bg-background` maps to `uiChatSurfaceBackground`); do not layer a second fade over it.
7. Pull-to-refresh is the existing `usePullRefresh` header and `refreshControl`, passed through the scroller's props. Never hold `refreshing` for an app-started refresh.

### Message rendering (`MessageView.tsx`, `toolView.ts`, `ui/motion.tsx`)
1. Every per-block / per-row component under `MessageView` is `memo`, with props that are part objects or primitives, never fresh arrays, objects or JSX.
2. Derived per-part data is cached in a `WeakMap` keyed by the part (`buildToolView`, `toolDiff`, `toolResultRecord`, `blocks()`).
3. Never `JSON.parse` / `JSON.stringify` tool results in render. Keep `detail` lazy; read `detailPreview` only inside a body that mounts while open; always pass tool output through `clipDetail` before `<Text numberOfLines>`.
4. **beUI components are animation-first.** Do not mount an animated beUI component on an idle row if a static branch will do. `ThinkingShimmer`, `AgentProgress`, `Loader` and the mount pops belong to the live row, the waiting row, or a row the reader just sent. History rows stay plain. Use `disableAnimation` for a component that must exist in a history row.
5. No Reanimated hooks on idle rows. Use the plain-versus-animated split chosen at mount (`EnterView`, `DisclosureCaret`).
6. Style objects are built once per theme (`WeakMap<Tokens, ...>`); never call style factories inline in render.
7. Layout measurements go in refs; only the derived value that changes output goes in state, and the setter bails when unchanged.
8. UI hidden while streaming must not follow the message object (`sameBar`).
9. `StreamingResponse` wraps a text block; it does not own the transcript state. Give it `status` and only the completion actions that are not already in the message's `ActionBar` (`showActions={!bar}` in `TextBlock`). Do not render a second copy/retry row.

### Markdown (`Markdown.tsx`, `markdownBlocks.ts`)
1. Never feed a growing string to the lexer. Go through `<Markdown streaming>` so only the open block re-lexes and re-renders, and lexes once: `splitMarkdownBlocks` hands the open block the tokens it already lexed (`block.tokens`) and `MarkdownBlock` parses those.
2. A renderer branch that depends on `streaming` must be reachable only from a fenced block (or widen `block.fenced`).
3. No cross-block lexer state. Anything needing document-wide context (reference links, footnotes) must be covered by the whole-text fallback in `markdownBlocks.ts`, with a case added to the differential test.
4. Changes to `splitMarkdownBlocks` keep `tests/markdownBlocks.test.ts` green and extend its corpus. Never seal a block before a blank line or when the next block starts on an unfinished line.
5. Block keys are the block index (blocks only append). Keep `Markdown` mounted across the streaming-to-settled transition.
6. Per-delta code in the markdown path is bounded by the open block, not the reply. Prefer exact early exits to caches.
7. Components the parser creates (`InlineCode`, cards) are memoised by value, because the parser hands them fresh style objects.
8. Keep `useDeferredValue` on streaming text and bypass it when `streaming` is false.
9. Fenced code renders through beUI `CodeBlock` with fixed line numbers and a `status`. The block is still parsed by the open-block path; do not re-tokenise the whole reply to find its language.
10. A reply settled when it mounts renders from `settledElements`: one parser per theme and the elements per text, kept for the most recent `SETTLED_TEXTS`. Switching back to a chat mounts elements it already parsed instead of lexing every visible reply again. Elements are immutable, so the cache is safe to share; keep anything per-instance (state, refs) in the components the renderer creates, never in the renderer.
11. Element keys inside a block come from `BlockKeys` (`markdownKeys.ts`). An element made from children takes its first child's key and only leaves count, so appending text never changes a key. A renderer override that builds an element from children goes through `keys.around` (or `keys.lend`), and `tests/markdownKeys.test.ts` streams the cases.

### Composer (`ChatScreen.tsx`, `prompt-input`)
1. The composer is beUI `PromptInput`, controlled by the draft store (`value`/`onValueChange`). There is one `TextInput`; never mount a second one for measurement or focus.
2. `onSubmit` calls the existing send path and clears the draft store; `loading` is the stop state only, not every running turn. While running with text, the primary button steers; the queue control stays on the row beneath.
3. Attachments are mapped to `PromptAttachment` once per change (`useMemo`), not rebuilt on every keystroke. The + menu only opens the existing attach flows.
4. Dictation, edit mode, restored drafts and slash/mention triggers live outside `PromptInput`; do not fork its internal state into a second draft.

### Animation and beUI (`src/components`, `ui/clock.ts`, `ui/loops.ts`)
1. Decorative loops use `useLoop` from `ui/clock.ts`: one shared timeline per spec, paused in the background, freezable with `holdLoops()`. Do not add a per-instance `withRepeat`, `setInterval` or `setTimeout` for decoration beside a beUI animation.
2. Animate only `transform` and `opacity` (the synchronous props). Anything else - `left`, `width`, SVG `d`/`cx`/`cy` - costs a shadow-tree commit that contends with React's commits.
3. A stepped animation needs a `useDerivedValue` between the timeline and the style, or it pushes a native update every frame.
4. One `useAnimatedStyle` result can drive many views; express per-view offsets as static styles so mapper count stays constant.
5. Animated components inside the transcript are `memo` (by-value comparator when callers build `style` inline) and build static child trees once.
6. Context values never contain `messages`; provide a stable store (`useTailStore`) and read primitives via `useSyncExternalStore`.
7. Isolate fast ticks (1 Hz or faster `setState`) in the smallest component that paints them.
8. Pause what can't be seen (`reduced`, background, `enabled`), and stop every animation on unmount.
9. beUI resolves colors through Uniwind (`useResolveClassNames('text-muted')`). The skin bridge in `ui/beui/theme.ts` writes both the light and dark variable sets on a skin/accent change; do not read a CSS variable in a loop or in a style factory that runs per render.
10. Moving between chats is a state swap under one mounted `TranscriptPane`, so its motion is opacity on persistent containers, never a remount: `SwitchFade` (`ui/motion.tsx`) restarts its opacity when `useSwitchEpoch` advances (`chat/switchTransition.ts`: a key change is a switch, but a fresh chat's draft re-keyed to its new session on first send is not), `Reveal` fades an empty state or the list in at mount (the empty state also rises by `ENTER_OFFSET` and fades out when the transcript replaces it), and a just-sent bubble takes beUI's `Message animateIn` once per id.

### Lists, theme, startup, persistence
1. Never derive colour inline: use the memoised helpers in `ui/color.ts`. Tokens are one object per skin, mode, accent and scale; never spread or clone `useTokens()` results into context values.
2. Unbounded or server-sized lists use `FlatList` over a flat cell model built by a pure, unit-tested `*ListItems.ts`. Row state flows through `extraData` and stable-identity maps. The transcript is the documented exception: it is a bounded page in `MessageScroller`.
3. Never key a memo on a whole snapshot, only on the slice. Per-chat derived values go through a stabiliser such as `stableActivities` so a stream delta doesn't change their identity.
4. Callbacks passed into memoised rows read the latest props through a ref. A hook that takes a function (`search`, `request`) keeps it in a ref, not in effect deps.
5. A screen off the launch path goes behind `lazyScreen` (or `require` inside an entry function). A native module used only in an async action loads with `await import()` inside it. Keep `open.tsx` entry modules free of heavy static imports. Expo SDK 57's metro `inlineRequires` is off and should stay off.
6. Persistence stays async, debounced and batched: no `*Sync` SQLite calls, and never `JSON.stringify` an unbounded payload (size-check incrementally, as `serializeTail` does).

## Measuring

- `npm run perf` micro-benchmarks the pure hot paths: the transcript reducer over a 5k-delta turn; a final answer streamed after six tool calls (`stream`: store-side work per beat, the markdown pass per beat, open-block remounts per key scheme); the session list build; colour derivation; tail serialisation. Compare before and after a change; Node numbers show ratios, not device milliseconds.
- Bundle impact: `npx expo export --platform android --dev --no-minify --output-dir <tmp>` (never into the repo), then inspect the `__d(...)` module boundaries.
- Device checks that tests cannot cover: stream a long reply with several tool calls, scroll up and back down during the stream, open the drawer mid-stream, then switch to Settings and back; try a 120-message thread; check a sent bubble's pop and a history row's stillness.

## Known remaining costs

- One very large open markdown block (a giant paragraph, loose list or fence) is still re-lexed whole per update: O(that block), not O(reply).
- Expanding a Tool run with hundreds of calls mounts every row in one commit. `FileDiff` is still one row per changed line when fully expanded.
- `MessageScroller` renders a `ScrollView`, so every loaded message stays mounted. The page is bounded at 120 today; if a thread grows past that, the scroller must gain a FlatList-backed implementation behind the same API.
- `AnimatedFace` (15 Hz) and beUI Loader (60 Hz) animate SVG/transform props, which cost a shadow-tree commit per tick. The bot-chat face is the only one that runs during streaming; the Bots tab's faces run while it is shown, stop while it is hidden or the drawer is closed, and pause for the length of a roster scroll (`faceClock.ts`).
- Streamed text reaches the layout in steps of 50 ms (`STREAM_NOTIFY_MS`) or more, and each beat lays out the new text at once. There is no reveal to hide a wrap; the open block is the only block that grows.
- Eager native modules still on the launch path: `expo-audio`, `expo-media-library`, `expo-video`, `expo-speech` (chat cards) and `expo-speech-recognition` (`chat/dictation.ts`). `@shopify/react-native-skia` is loaded on the first image generation (`GeneratedImageCard`) or voice take (`DictationControls`), not with the chat.
