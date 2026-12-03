"""One bounded, owner-armed cadence per Workspace."""
import time

from loop_runner import atomic_json, runtime_digest
from score_composer import read_json


class Cadence:
    def __init__(self, app):
        self.app = app
        self.path = app.state / 'cadence.json'

    def read(self):
        return read_json(self.path) if self.path.exists() else None

    def view(self):
        record = self.read()
        return {k: v for k, v in record.items() if k != 'program'} if record else None

    def arm(self, program, plan_id, now=None):
        with self.app.lock:
            previous = self.read()
            if previous and previous['state'] == 'armed':
                raise ValueError('stop the active cadence before arming another')
            plan = self.app.compile(program)
            spec = program.get('schedule')
            if not spec or not plan['ready'] or plan['plan_id'] != plan_id:
                raise ValueError('compile and approve the current scheduled score first')
            self.write(dict(
                state='armed', program=program, plan_id=plan_id, runtime=runtime_digest(),
                task=program['task']['summary'], remaining=spec['max_runs'],
                next_at=(time.time() if now is None else now) + spec['interval_minutes'] * 60,
                last_run=None, note=None,
            ))
            return self.view()

    def write(self, record):
        atomic_json(self.path, record)

    def stop(self):
        with self.app.lock:
            value = self.read()
            if value and value['state'] == 'armed':
                self.write(dict(value, state='stopped', next_at=None))
            return self.view()

    def tick(self, now):
        with self.app.lock:
            value = self.read()
            if not value or value['state'] != 'armed' or now < value['next_at']:
                return
            try:
                if value.get('runtime') != runtime_digest():
                    raise ValueError('runner runtime changed; recompile and arm again')
                plan = self.app.compile(value['program'])
                if not plan['ready'] or plan['plan_id'] != value['plan_id']:
                    raise ValueError('compiled score or host routing changed; recompile and arm again')
            except (ValueError, OSError) as error:
                self.write(dict(value, state='held', note=str(error), next_at=None))
                return
            if self.app.unfinished():
                note = 'Workspace has an unfinished run'
                if value['note'] != note:
                    self.write(dict(value, note=note))
                return
            if value['last_run']:
                last = self.app.inspect(value['last_run'], events=False)
                if last['status'] != 'completed':
                    self.write(dict(value, state='held', note='previous occurrence did not complete', next_at=None))
                    return
            value['remaining'] -= 1
            value['state'] = 'armed' if value['remaining'] else 'completed'
            value['next_at'] = (now + value['program']['schedule']['interval_minutes'] * 60
                                if value['remaining'] else None)
            # Reserve an occurrence before creating its journal. After a crash
            # the reserved occurrence is not replayed.
            value['note'] = 'Occurrence reserved; inspect run history if launch was interrupted'
            self.write(value)
            try:
                value['last_run'] = self.app.start(value['program'])['id']
                value['note'] = None
            except (ValueError, OSError) as error:
                value.update(state='held', note=str(error), next_at=None)
            self.write(value)
