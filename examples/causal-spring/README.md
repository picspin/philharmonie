# Synthetic spring causal check

This offline example locks the simulator and measurement as ground bass.
It compares two declared local models that agree on the observational point.
Design selects the most discriminating force in a finite benchmark set.
Snare checks that the supplied measurement matches that force and supports
exactly one candidate within the declared tolerance. Missing, incompatible
or inconclusive evidence stops the score before the conclusion movement.

Run from the repository root:

```sh
task=$(mktemp -d)
cp examples/causal-spring/{study.py,reading.json,program.json} "$task/"
python3 concert-hall/server.py --root "$task" --state "$task-state"
```

In the Hall, open **完整曲谱 JSON**, paste the copied `program.json`, apply it,
compile it, review the scope, and start the run. To use the DSH plugin,
register the copied task directory as a Workspace and import the same score.
The example only proposes a synthetic intervention and consumes a frozen
reading. It issues no real-world intervention.
