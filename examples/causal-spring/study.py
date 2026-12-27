"""A fixed, synthetic spring benchmark with one unknown local mechanism."""
import json
import math
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
MODELS = {'linear': lambda force: force / 2, 'nonlinear': lambda force: force / 2 + force * (force - 1) / 4}
# At force=1 the models agree. Choose from a finite benchmark set, before reading
# the synthetic measurement. The fixed backbone is displacement = force / 2.
FORCES = (1, 2, 3)
TOLERANCE = 0.1


def save(filename, value):
    (ROOT / filename).write_text(json.dumps(value, indent=2) + '\n', encoding='utf-8')


def design():
    force = max(FORCES, key=lambda f: abs(MODELS['linear'](f) - MODELS['nonlinear'](f)))
    return {'force': force, 'predictions': {name: model(force) for name, model in MODELS.items()},
            'tolerance': TOLERANCE}


def main(stage):
    if stage == 'design':
        # Invalidate any conclusion or evidence left by an earlier experiment
        # before proposing a new intervention.
        (ROOT / 'conclusion.md').unlink(missing_ok=True)
        (ROOT / 'evidence.json').unlink(missing_ok=True)
        save('design.json', design())
        return 0
    if stage == 'review':
        (ROOT / 'conclusion.md').unlink(missing_ok=True)
        (ROOT / 'evidence.json').unlink(missing_ok=True)
        try:
            design_record = json.loads((ROOT / 'design.json').read_text())
            if design_record != design():
                raise ValueError('design no longer matches the fixed benchmark')
            reading = json.loads((ROOT / 'reading.json').read_text())
            if not isinstance(reading, dict) or reading.get('force') != design_record['force']:
                raise ValueError('measurement does not match the proposed intervention')
            observed = reading.get('displacement')
            if type(observed) not in (int, float) or not math.isfinite(observed):
                raise ValueError('measurement must be finite')
            matched = [name for name, prediction in design_record['predictions'].items()
                       if abs(prediction - observed) <= TOLERANCE]
            if len(matched) != 1:
                raise ValueError('abstain: measurement does not identify exactly one supported model')
            save('evidence.json', {'supported': matched[0], 'observed': observed, **design_record})
        except (OSError, ValueError, OverflowError) as error:
            print(str(error), file=sys.stderr)
            return 2
        return 0
    evidence = json.loads((ROOT / 'evidence.json').read_text())
    (ROOT / 'conclusion.md').write_text(
        f"Synthetic benchmark supports the **{evidence['supported']}** model at force "
        f"{evidence['force']}. Measured displacement: {evidence['observed']}.\n\n"
        "This comparison covers two declared explanations and one intervention. "
        "The models agree at force 1. The result does not establish a global causal graph.\n",
        encoding='utf-8',
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1]))
