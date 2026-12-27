"""Persistent owner-Host JSONL bridge; never accepts browser filesystem paths."""
import copy
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('philharmonie_workbench', ROOT / 'concert-hall/server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

class Bridge:
    def __init__(self, config):
        self.config = config
        state = Path(config['state']).resolve()
        if config.get('demo'):
            state.mkdir(parents=True, exist_ok=True, mode=0o700)
            root = state / 'demo-task'
            if not root.exists():
                shutil.copytree(ROOT / 'examples/bach-search', root)
        else:
            root = Path(config['root'])
        self.base_registry = server.read_json(config['registry']) if config.get('registry') else {'models': []}
        self.app = server.Workbench(root, state, self.base_registry, config.get('demo', False), config.get('adapters'))
        self.bindings_path = state / 'dsh-bindings.json'

    def bindings(self):
        return server.read_json(self.bindings_path) if self.bindings_path.exists() else {}

    def session(self, identity):
        binding = self.bindings().get(identity)
        runs = [r for r in self.app.runs() if binding and r['task']['id'] == binding['program']['task']['id']]
        run = None
        if runs:
            selected = next((r for r in reversed(runs) if r['status'] not in ('completed', 'failed', 'cancelled')), runs[-1])
            details = self.app.inspect(selected['id'])
            run = {**selected, 'status': details['status'], 'chapter': details['progress']['chapter'],
                   'active': details['progress']['active']}
        return dict(sessionId=identity, binding=binding, run=run)

    def request(self, request):
        identity = request.get('sessionId')
        source = request.get('sessionSource') or 'dsh'
        if source not in ('dsh', 'pi', 'hermes'):
            raise ValueError('invalid Session source')
        if source != 'dsh' and not identity:
            raise ValueError('Session source requires a Session ID')
        session = f'{source}:{identity}' if identity and source != 'dsh' else identity
        method, path, body = request.get('method'), request.get('path'), request.get('body') or {}
        registry = copy.deepcopy(self.base_registry)
        available = set(request.get('available', []))
        for model in registry['models']:
            model['enabled'] = model.get('enabled', True) and model['id'] in available
        with self.app.lock:
            self.app.registry = registry
            if request.get('operation') == 'schedule-tick':
                self.app.cadence.tick(time.time())
                return self.app.cadence.view()
            return self.dispatch(method, path, body, session)

    def dispatch(self, method, path, body, session):
        if method == 'GET':
            if path == 'config':
                return dict(**self.app.config(), embedded=True, **self.session(session))
            if path == 'session':
                return self.session(session)
            if path == 'example':
                return server.read_json(ROOT / 'examples/bach-search/program.json')
            if path == 'schedule':
                return self.app.cadence.view()
            if path == 'scores':
                return self.app.scores()
            if path == 'runs':
                return self.app.runs()
            if path.startswith('runs/'):
                return self.app.inspect(path.split('/')[1])
        elif method == 'POST':
            if path == 'schedule':
                return self.app.schedule(body)
            if path == 'binding':
                if not session:
                    raise ValueError('select a Session before changing its binding')
                if body.get('action') == 'unlink':
                    bindings = self.bindings()
                    if bindings.pop(session, None) is not None:
                        server.atomic_json(self.bindings_path, bindings)
                    return self.session(session)
                program = body['program']
                self.app.compile(program)
                bindings = self.bindings()
                bindings[session] = dict(program=program)
                server.atomic_json(self.bindings_path, bindings)
                return self.session(session)
            if path == 'compile':
                return self.app.compile(body['program'])
            if path == 'scores':
                return self.app.save(body['program'])
            if path == 'runs':
                return self.app.start(body['program'])
            if path.startswith('runs/'):
                return self.app.control(path.split('/')[1], body['action'])
        raise ValueError('unsupported bridge operation')


def main():
    bridge = None
    for raw in sys.stdin:
        identity = None
        try:
            if len(raw) > 2 * 1024 * 1024:
                raise ValueError('bridge message too large')
            message = json.loads(raw)
            identity = message['id']
            if message.get('operation') == 'init':
                if bridge is not None:
                    raise ValueError('already initialized')
                bridge = Bridge(message['config'])
                value = {'ready': True}
            else:
                if bridge is None:
                    raise ValueError('bridge is not initialized')
                value = (bridge.app.cadence.view() if message.get('operation') == 'schedule-status'
                         else bridge.request(message))
            result = dict(id=identity, value=value)
        except Exception as exc:
            result = dict(id=identity, error=str(exc))
        print(json.dumps(result, ensure_ascii=False, allow_nan=False), flush=True)
    if bridge:
        bridge.app.close()

if __name__ == '__main__':
    main()
