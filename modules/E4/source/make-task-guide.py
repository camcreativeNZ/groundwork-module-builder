"""Makes assets/AI-use-guide-for-a-task.docx for module E4: a one-page guide an educator fills in
for one task and gives to learners.

Run from the repository root:  python3 modules/E4/source/make-task-guide.py
Uses the shared house styles in kits/rollout-toolkit/house.py.
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'kits', 'rollout-toolkit'))
import house  # noqa: E402

OUT = os.path.join(ROOT, 'modules', 'E4', 'assets', 'AI-use-guide-for-a-task.docx')


def make_guide(path):
    doc = house.new_document('AI use guide for a task (template)')

    def para(text, style=None):
        return house.add_inline(doc.add_paragraph(style=style), text)

    def bullets(items):
        for t in items:
            house.add_inline(doc.add_paragraph(style='List Bullet'), t)

    doc.add_paragraph('[Task name]: AI use guide', style='Title')
    para('This template is a starting point. Change it to fit your task, and follow your school or '
         'provider\'s rules. Delete these grey notes when you\'ve finished.', 'Template note')
    para('Task: [task name]. Due: [date]. Teacher or tutor: [name].')

    doc.add_heading('How much AI can you use?', level=1)
    para('Tick one box.', 'Template note')
    house.checkbox(doc, '**No AI.** Do this task without any AI tools.')
    house.checkbox(doc, '**AI for ideas and checking only.** You may use AI to find ideas or check spelling '
                        'and grammar. Every word you hand in is your own.')
    house.checkbox(doc, '**AI allowed if you say how you used it.** You may use AI for [what], as long as you '
                        'say how you used it.')

    doc.add_heading('What you may use AI for', level=1)
    bullets(['[For example: finding ideas, explaining a tricky idea, checking spelling and grammar.]'])

    doc.add_heading('What you may not use AI for', level=1)
    bullets(['[For example: writing any part of your answer, or making up sources or quotes.]'])

    doc.add_heading('How to say how you used AI', level=1)
    para('At the end of your work, write one sentence saying how you used AI, or that you didn\'t. For example: '
         '"I used AI to explain [topic], then checked it in [source]."')

    doc.add_heading('What you\'ll hand in to show your thinking', level=1)
    bullets(['[For example: your plan and notes, a draft, or a short conversation with me about your work.]'])

    doc.add_heading('If there\'s a concern', level=1)
    para('If I have a question about your work, I\'ll talk with you first and ask you to explain your thinking. '
         'If I\'m still concerned, I\'ll follow [the school or provider\'s] academic integrity process. '
         'Being honest about how you used AI always helps.')
    doc.save(path)
    return path


if __name__ == '__main__':
    out = make_guide(OUT)
    print('Saved', os.path.relpath(out, ROOT))
