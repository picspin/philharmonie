# DSH Concert Hall adapter

This adapter contributes only the supported `main`, `sidebar.panellist` and
`conversation.session.header.actions` slots. It does not replace the native
conversation header or claim a native full-width Ribbon slot. The main panel
embeds the independent workbench; it owns that panel's collapsible graph.

The installable package is now the **repository root**, not this subdirectory.
The tarball includes Python scripts, schemas and web assets. No pre-existing
`/home/.../philharmonie` checkout or global fallback search is required.

## Install into an isolated profile

Use Node >=24.9 and DSH 0.2.2-alpha.2 (the source contract reviewed here is
`deepseek-ai/deepseek-harness@ce7073d51254c26cd63b22a60835b8f948deb447`).
The target machine also needs Python 3.10+ and `jsonschema>=4.18`.

The npm release's dependency ranges currently mix incompatible Cordis alpha
versions: `dsh-app-boot@0.2.2-alpha.2` calls the three-argument `internal/update`
hook, whereas `cordis@4.0.6-alpha.2` supplies two arguments. This breaks native
settings saves (`settings/rejected: next is not a function`), including the
first-run Preview Notice. Our smoke runtime pins the matching alpha.1 core
family in `tests/official-runtime/package.json`; it does not patch runtime code
or pre-acknowledge the notice. Reproduce that isolated runtime with:

```bash
mkdir -p /tmp/phil-dsh-runtime
cp dsh-plugin-philharmonie/tests/official-runtime/package.json /tmp/phil-dsh-runtime/package.json
npm install --prefix /tmp/phil-dsh-runtime --no-audit --no-fund
export PATH="/tmp/phil-dsh-runtime/node_modules/.bin:$PATH"
```

Use this runtime for the installation below when testing this pinned DSH
release. A future DSH upgrade needs its own compatibility validation.

```bash
python3 -m pip install -r requirements.txt
node dsh-plugin-philharmonie/build.mjs --check
npm pack
# Initialize the shipped web profile without launching it:
dsh --profile web --dump-default-config
# Install the packed repository, not ./dsh-plugin-philharmonie:
dsh plugin --profile web add /absolute/path/dsh-plugin-philharmonie-0.1.0.tgz
```

Before booting, create an owner-controlled overlay `philharmonie.local.yml`:

```yaml
- id: philharmonie
  config:
    state: /absolute/path/outside-task/philharmonie-state
```

```bash
dsh --profile web --patch /absolute/path/philharmonie.local.yml --no-open
```

With `state` configured, the Hall uses DSH's registered local Workspaces. Open
from a Workspace's Session to use that root. The global Hall selects the only
registered Workspace automatically or shows the picker when there are several.
The state directory must sit outside the selected root. Each canonical root
has independent Hall bindings, scores and journals. The browser sends a
Workspace identity and the DSH host resolves the directory.

Add `demo: true` for the packaged offline example, or use a fixed `root` for an
existing single-root profile. Existing fixed-root and demo histories remain in
the original state directory. Workspace mode creates a separate state namespace.
You can also set `registry`, `python`, and `modelBindings`:

```yaml
- id: philharmonie
  config:
    root: /absolute/path/disposable-task
    state: /absolute/path/outside-task/philharmonie-state
    registry: /absolute/path/hall-registry.json
    modelBindings:
      - id: the-model-id-accepted-by-your-hall-cli
        provider: the-dsh-provider-id
        model: the-dsh-model-id
```

Tier support still comes from the explicit hall registry. Each enabled registry
model must have an explicit runtime-id → DSH provider/model binding present in
the active Host catalog. Missing/failed provider discovery disables the candidate.
The host never invents tier support from a name or assumes DSH provider ids are
valid Hermes/Claude/Codex flags. Running agent movements still use the existing
hall adapters; this does not implement a new DSH-native model-pinning runtime.
The offline shell demo needs no model mapping or paid API calls.

## Session and task identity

The global sidebar entry works without a selected Session. The compact action
on a nonblank Session opens the Hall for that Session, preserving DSH's own
selection/title/navigation. In the Hall, explicitly bind the current task to the
Session. Merely opening or switching Sessions does not reassign a task. Multiple
Sessions can refer to the same task id and observe its latest run. Binding and
run identity survive Host/plugin restart in the configured state directory.
The Hall navigation provides “返回 DSH 会话” without changing the native
Session selection, and “全局大厅” to clear the Hall's Session context. The chosen
Hall context is retained per browser tab when session storage is available.
Embedded run history follows the edited task id; choosing a different task
clears its controls instead of exposing another task's run. The standalone
workbench retains its global run history. Unapplied JSON must be applied before
binding. Changing an existing task's summary does not mint a new task identity.
Uncertain runs require the existing CLI reconciliation; there is no blind retry.

Owner-only Fetch routes run through the authenticated DSH Connection carrier.
Browser requests cannot supply task roots, registry paths or Python commands.
Plugin disposal releases routes, panel subscriptions and the bridge; independent
workers and their journal remain recoverable. No cross-origin standalone-server
port or local bearer token is exposed in the iframe.

## Verification

```bash
node dsh-plugin-philharmonie/tests/plugin.test.mjs
node dsh-plugin-philharmonie/build.mjs --check
python3 concert-hall/tests/e2e_workbench.py  # optional Playwright + Chromium
```

The seven local plugin tests cover wire/config validation, explicit Host model
mapping, real persistent bridge/runner decisions, multi-Session binding across
restart, additive slot registration, closure-factory loading and lifecycle routes.
Those focused tests are complemented by the browser workflow: standalone
HTTP/compiler/runner behavior and installation of the actual packed bundle into
an official DSH profile. The official smoke persists two closed offline Session
recordings through DSH's JSONL provider, then uses the native sidebar and header
slots. It verifies binding, real loop execution, per-task history, return to the
unchanged conversation, reload restoration, and anonymous route rejection.
It needs no provider credentials or model calls; it does not verify paid model
execution through a DSH-native agent adapter.

The separate remote Cordis branch adds agent tools and a global Tacet hook, not
this UI. Its source and limitations are reviewed in `design/REMOTE_ALIGNMENT.md`;
those tool/runtime capabilities have not been silently merged or advertised here.

`Concert Hall browser` CI also installs the packed bundle into the pinned official
DSH profile and exercises the real authenticated panel and nonblank-Session
header flow. Artifacts include `dsh-session-header.png` and
`dsh-session-restored.png` alongside desktop/mobile panel screenshots.


## Event instrumentation / 事件音效

The Hall has an opt-in Web Audio sound desk in both standalone and DSH views.
Every newly opened view starts muted; only volume is saved locally. Enable it
with the visible button, choose a volume, and use “试听”. Audio is synthesized
locally with short motifs; no sound files, permissions, model tokens, network
requests, or background music are required. Coding uses triangle-wave tones;
AI4Science uses sine-wave tones. This is synthetic instrumentation, not sampled
acoustic instruments. Sound never changes a verdict or controls execution.

| Event | Motif |
| --- | --- |
| Start / resume | Rising entry |
| Compile ready / hook pass | Two short high notes |
| Unresolved route / hook blocked / reconciliation | Low semitone warning |
| Loop keep / discard / crash | Rising triad / soft descent / low tension |
| Completed / failed / cancelled / paused | Cadence / low descent / falling pair / repeated pair |
| Save or bind a task | Single confirmation note |
| Step completed | Optional short note; disabled by default |

A poll burst plays its highest-priority cue; rapid lower-priority cues are
coalesced. History selection and repeat polls are silent. Hidden views consume
events silently and stop pending notes, so returning does not replay a backlog.
Unsupported or suspended audio leaves all visual controls working.

Hook adapters can append `{type: "hook_result", outcome: "pass" | "fail" |
"blocked"}` to an observed event stream. A frontend integration can instead
announce an already-decided outcome in the Hall document:

```js
document.dispatchEvent(new CustomEvent('philharmonie:cue', {
  detail: { cue: 'hook_pass' } // or hook_block, failure
}));
```

This document-local channel accepts only the predefined motif names; it does
not execute a hook or load URLs. Existing CLI-only hooks are not automatically
streamed into the Hall: their adapter must publish the outcome. Visual status
remains the authoritative, accessible feedback.


## Live run graph and Snare

The run graph displays the saved plan for the selected run. It marks active
steps, keeps parallel steps visible together, and shows failed attempts and Bach
variation decisions in the run timeline. The Session header summarizes the
current chapter. The Hall restores a selected run for each task in the current
browser tab while that run remains available.

Set the optional `verify_rung` on a movement to `lint`, `unit`, `e2e`, or
`security`. Snare displays coverage from the task root's `AGENTS.md` separately
from the pass and failure counts recorded for marked movements. The score's
existing command and runner controls govern execution. Unmarked movements still
appear in the timeline. Sound cues follow the same recorded verification results.

If a worker receipt is uncertain, inspect the addresses and receipt evidence in
the graph. Resume can consume a valid receipt. If the worker has stopped and no
receipt is available, use the existing CLI reconciliation procedure in the
[runner guide](../references/composite-runner.md). Finish or recover runs with
their original runtime before upgrading when its fingerprint differs. Historical
logs remain readable and incomplete evidence is shown as unknown.


## Task templates

Choose a task template, then click **新曲谱**. Feature development follows a
string quartet with a contract, implementation, independent counterpoint review
and acceptance. Hotfixes start from a reproducer and include rollback review.
Research templates provide different chapters and architecture choices for
general exploration, materials benchmarks, physics benchmarks and clinical
literature evidence. Each chapter records a named Markdown artifact below
`.philharmonie/<task-id>/` for the next chapter. The two exploration reviews
produce separately named reports before the concluding movement. The Bach
metrics template remains available independently.

Deployment and architecture choices become context for the Hall adapters. They
do not provision infrastructure. Before running an agent draft, configure the
model registry and set the protected files, write manifests and verification
commands for the specific repository. The defaults assume a `SPEC.md` contract.

The synthetic spring benchmark exercises a fixed local mechanism, a proposed
intervention, an independent recorded measurement, and a Snare gate before the
conclusion. Import the provided score into a registered Workspace to inspect
the resulting plan, evidence and decision in the Hall. See [the example](../examples/causal-spring/README.md).

## Host adapter routing and scheduled scores

New Compose drafts declare each seat's section, executor, tool ceiling and
isolation. Configure concrete adapters in the owner profile, for example:

```yaml
    adapters:
      default: claude
      violin_1: codex
```

The standalone server and compiler accept the same mapping from a JSON file
via `--adapters`. An existing explicit chair `hall` has priority, then the
section binding, then the host default. Without a binding the draft stays
unresolved. The compiler checks the chosen adapter and seals it into the
execution plan. Model IDs and capability tiers still resolve through the
model registry and DSH inventory.

Compose offers **论文追踪 · 文献回旋曲** for public literature on benign research
topics. Its search, independent duplicate/evidence review and digest are
separate movements. Supply the research topic, source access and SPEC.md
before use. The template asks the reviewing seat to check citations and
deduplicate items. It needs a configured model, compatible tools and a
human review of the resulting evidence.

A score can also declare `schedule: {interval_minutes: 1440, max_runs: 7}`.
Enable it in Compose, compile, review the frozen score, and explicitly arm
it. Each Workspace can have one armed schedule. The global Hall shows Workspace run history, including scheduled runs.
The host runs the schedule with the browser closed and rediscovers persisted schedules in registered Workspaces
on restart. The first run is due after one interval. Missed intervals
collapse to one due occurrence. Busy Workspaces defer execution. Failed
occurrences and changes to the sealed runtime or routes require new
authorization before another scheduled run. Stop disables future occurrences
and any already launched run can be controlled from its run view.

The graph displays saved chapter transitions and their prerequisites.
Unassigned sections appear under Tacet. The runner fingerprint changes in
this release, so finish or recover active older runs with their pinned
runtime before upgrading.


Choose a boolean result from a direct prerequisite in the chapter editor, or set
`"when": {"chapter": "review", "path": "review.json", "equals": true}`.
The prerequisite must be a single command movement that declares the named
output. The output must contain a JSON boolean under `continue`. The runner
makes the decision from this run's recorded output. An unmatched condition
skips that chapter and chapters requiring it. Invalid evidence blocks the
run, with the reason shown in the graph. Independent branches can select the
other boolean outcome.

See the [literature digest example](../examples/literature-digest/README.md)
for an offline check with real publisher metadata and a conditional digest.

## Session unlinking and Workspace versions

Use **取消关联** in the Hall to remove its association for the opened Session.
The saved score library, run journals and native Session remain available.
Unlinking does not stop active runs or disarm already armed cadences, because
cadences are Workspace-level schedules.
The global Hall accepts a Pi or Hermes Session ID as a manual external
association within the selected Workspace. It stores the source with the ID
and does not read the external harness's Session files.

The legacy DSH API supplies a Workspace path. DSH 0.4.0-alpha.1 supplies the
default environment's main directory instead. Philharmonie uses a single
execution root per Hall. Additional Environment directories are not implicit
write roots. The browser CI matrix installs each runtime separately.

## Video score drafts and deployment context

Video Compose drafts expose an ordered shot list (ID, type, duration, chapter,
description, render engine and output). To render a shot, bind its chapter to
an existing trusted command chair. Set its command executable to the same
value as `video.shots[].engine`, and declare the shot artifact in the movement's
`outputs` and in `video.shots[].output`. Different shot chapters can run
different executables. The compiler checks these bindings and keeps unbound
shots in draft. Existing runner consent still applies. Install and configure
the actual renderer locally. The template does not bundle rendering engines.

Bench science offers local experiments, batch/HPC, accelerated nodes and
experiment queues. Clinical evidence adds an isolated review setting.
Video offers local previews, dedicated render workers and render farms.
These choices are task context. The configured commands or Hall adapters
still determine where the work actually executes.

External references are owner-entered labels. They are not authenticated
membership in the named harness. Workspace selection here scopes Hall state
within the owner-authorized host. Shot duration describes editorial intent.
Render commands enforce any actual media duration requirements.

The 0.4 CI lane uses that release's dependencies. The Cordis overrides in
the legacy lane address the older release's specific dependency mismatch.
