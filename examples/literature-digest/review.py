"""Compare owner-supplied DOI metadata and emit a bounded chapter decision."""
import json
from pathlib import Path
import re
import sys


def load(name):
    rows = json.loads(Path(name).read_text(encoding='utf-8'))
    if not isinstance(rows, list) or len(rows) > 1000:
        raise ValueError(f'{name} must contain at most 1000 records')
    records = {}
    for row in rows:
        if not isinstance(row, dict) or any(not isinstance(row.get(key), str)
                                            for key in ('doi', 'title')):
            raise ValueError(f'{name} requires DOI and title for every record')
        doi = re.sub(r'^(?:doi:\s*|https?://(?:dx\.)?doi\.org/)', '', row['doi'].strip(), flags=re.I).casefold()
        title = ' '.join(row['title'].split())
        if not re.fullmatch(r'10\.\d{4,9}/\S+', doi) or not title:
            raise ValueError(f'{name} contains invalid DOI metadata')
        if doi in records and records[doi].casefold() != title.casefold():
            raise ValueError(f'conflicting metadata for {doi}')
        records[doi] = title
    return records


def review():
    known = load('known.json')
    incoming = load('incoming.json')
    for doi in known.keys() & incoming.keys():
        if known[doi].casefold() != incoming[doi].casefold():
            raise ValueError(f'catalog conflict for {doi}')
    evidence = {'continue': bool(incoming.keys() - known.keys()),
                'new': [{'doi': doi, 'title': title} for doi, title in incoming.items() if doi not in known],
                'duplicates': sorted(known.keys() & incoming.keys())}
    Path('review.json').write_text(json.dumps(evidence, indent=2) + '\n', encoding='utf-8')


def digest():
    evidence = json.loads(Path('review.json').read_text(encoding='utf-8'))
    Path('digest.json').write_text(json.dumps(evidence['new'], indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    {'review': review, 'digest': digest}[sys.argv[1]]()
