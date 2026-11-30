# AI Rollout Toolkit

The downloadable kit (7 Word files, 1 PowerPoint, a PDF copy of each, a Read me first PDF and the house fonts).

- `wording.md`: the approved wording (exported from the Claude Doc "AI Rollout Toolkit: wording").
- `build.py`: makes everything and the zip. Run from the repository root: `python3 kits/rollout-toolkit/build.py`
  (needs python-docx, python-pptx, PyYAML, fonttools, brotli and LibreOffice).
- `house.py` (Word styles, colours from `themes/groundwork/theme.yaml`), `policy.py` (also used by G6),
  `slides.py`, `fonts.py`.
- `dist/Groundwork-AI-Rollout-Toolkit.zip`: the finished zip the website sells. Rebuild and commit it after any change.

To update: change `wording.md`, change the version in `house.py` (footer) and `build.py`, rebuild.
