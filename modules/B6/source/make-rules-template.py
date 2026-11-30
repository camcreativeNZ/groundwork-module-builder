"""Makes assets/AI-rules-template.docx for module B6: a one-page set of AI rules for a small business.

Run from the repository root:  python3 modules/B6/source/make-rules-template.py
Uses the shared house styles in kits/rollout-toolkit/house.py (the same ones as the G6 policy template).
"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'kits', 'rollout-toolkit'))
import house  # noqa: E402

OUT = os.path.join(ROOT, 'modules', 'B6', 'assets', 'AI-rules-template.docx')


def make_rules(path):
    doc = house.new_document('AI rules (template)')

    def para(text, style=None):
        return house.add_inline(doc.add_paragraph(style=style), text)

    def bullets(items):
        for t in items:
            house.add_inline(doc.add_paragraph(style='List Bullet'), t)

    doc.add_paragraph('[Business name] AI rules', style='Title')
    para('This template is a starting point, not legal advice. Change it to fit your business, '
         'and delete these grey notes when you\'ve finished.', 'Template note')
    para('These rules are for everyone who works for [Business name]. Last looked at: [date].')

    doc.add_heading('The AI tools we use', level=1)
    bullets([
        'We use [the business\'s AI tool], signed in with the business account.',
        'No personal accounts for work. To try a new tool, ask [name] first.',
    ])

    doc.add_heading('What never goes in', level=1)
    bullets([
        'Customer or client names, phone numbers, email addresses and home addresses.',
        'Anything about someone\'s health, such as allergies or medical notes.',
        'Bank details, card numbers, passwords and logins.',
        '[Anything else private to your business, such as staff pay or prices you haven\'t published.]',
    ])
    para('Use placeholders such as [Customer] and [amount], and add the real details yourself.', 'Template note')

    doc.add_heading('Checking before it goes out', level=1)
    bullets([
        'Whoever writes it checks it: every fact, price, date and promise.',
        'Posts and customer emails are also checked by [name] before they go out.',
    ])

    doc.add_heading('If something goes wrong', level=1)
    bullets([
        'Stop, and tell [name] the same day. Don\'t just delete the chat.',
        'Nobody gets in trouble for telling.',
    ])

    doc.add_heading('Who looks after these rules', level=1)
    para('[Name] looks after these rules. We go through them together when someone new starts, keep them in '
         '[the staff room and our group chat], and look at them again every [January].')
    doc.save(path)
    return path


if __name__ == '__main__':
    out = make_rules(OUT)
    print('Saved', os.path.relpath(out, ROOT))
