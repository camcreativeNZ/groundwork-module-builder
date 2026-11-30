"""Makes assets/AI-use-policy-template.docx for module G6.

Run from the repository root:  python3 modules/G6/source/make-policy-template.py
The wording lives in kits/rollout-toolkit/policy.py, shared with the AI Rollout Toolkit.
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'kits', 'rollout-toolkit'))
from policy import make_policy  # noqa: E402

out = make_policy(os.path.join(ROOT, 'modules', 'G6', 'assets', 'AI-use-policy-template.docx'))
print('Saved', os.path.relpath(out, ROOT))
