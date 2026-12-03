# Offline literature metadata check

Copy this example into a disposable DSH Workspace and import `program.json`
through Compose. The first movement normalizes DOIs and compares candidate
metadata against the supplied catalog. The second runs only if the first finds
an unseen DOI. Conflicting metadata fails the verification. The gate is based
on the command receipt from this run.

The example uses frozen public metadata from two publisher pages:
[Scanning probe microscopy](https://www.nature.com/articles/s43586-021-00033-2)
and [Ultrahigh spatiotemporal resolution terahertz scanning tunnelling microscopy](https://www.nature.com/articles/s42254-026-00952-7).

Replace the input catalog and incoming list with your own exported metadata.
The fixture checks identity and duplicates, with deeper evidence review handled
in the literature-watch score. It runs without network access. Check the Hall
timeline before opening a digest from an earlier run in the same directory.
