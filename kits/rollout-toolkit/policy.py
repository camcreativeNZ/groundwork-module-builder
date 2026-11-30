"""The AI use policy template: the G6 download and piece 2 of the AI Rollout Toolkit.

A starting point for an organisation's own AI use policy. It uses real Word headings (so screen
readers can move through it), the house fonts and colours, and no logo.
"""
import house


def make_policy(path, footer=None):
    doc = house.new_document('AI use policy (template)', footer=footer)

    def para(text, style=None):
        return doc.add_paragraph(text, style=style)

    def bullets(items):
        for t in items:
            doc.add_paragraph(t, style='List Bullet')

    doc.add_paragraph('[Organisation name] AI use policy', style='Title')
    para('This template is a starting point, not legal advice. Change it to fit your organisation, '
         'and ask your privacy contact or a lawyer to check it. Replace everything in [square brackets], '
         'and delete these grey notes when you have finished.', 'Template note')
    para('Version [1.0]. Approved by [name and role] on [date]. Next review: [date].')

    doc.add_heading('1. Purpose and scope', level=1)
    para('We use AI tools to save time on routine work, such as first drafts, summaries and research, '
         'while keeping our clients, our people and our information safe.')
    para('This policy applies to everyone who works for [Organisation name], including employees, '
         'contractors and volunteers. It takes about five minutes to read.')
    para('Tip: keep the whole policy to one or two pages. If people can\'t read it in five minutes, they won\'t.', 'Template note')

    doc.add_heading('2. Approved tools and accounts', level=1)
    bullets([
        'Use only the AI tools on our approved list: [where to find the list, for example the intranet page].',
        'Always sign in with your work account, never a personal one, for work.',
        'Don\'t install AI browser add-ons or apps without approval. Ask [IT contact] first.',
        'To suggest a new tool, contact [IT contact]. We\'ll check how it handles our information before anyone uses it.',
    ])

    doc.add_heading('3. What never goes into an AI tool', level=1)
    para('Even in an approved tool, never enter:')
    bullets([
        'passwords, access codes or security details',
        'health information about anyone',
        'other people\'s personal details or financial information, such as bank or card details',
        '[client or customer information marked confidential]',
        '[anything else specific to your organisation, such as unpublished results or legal matters]',
    ])
    para('Share only what the task needs. Use placeholders such as [Customer] or [Staff member], '
         'and add the real details yourself afterwards.')

    doc.add_heading('4. Checking and ownership', level=1)
    bullets([
        'Whoever sends, publishes or acts on AI-assisted work checks it first, and owns it.',
        'Check facts, figures, names, dates and sources. AI tools can sound confident and still be wrong.',
        'Decisions about people, such as hiring, pay, performance or discipline, are made by people. '
        'AI can help prepare information, but a person decides.',
        'Be open about AI use when someone would want to know, or when [client or industry rules] ask. '
        'Tell people before an AI tool records or summarises a meeting.',
        'Never use AI to create fake people, reviews, quotes or images of real people.',
    ])

    doc.add_heading('5. Reporting a slip', level=1)
    para('If you put information into an AI tool that shouldn\'t have gone in, or AI-assisted work went out '
         'with a mistake:')
    bullets([
        'stop, and don\'t add anything more',
        'tell [your manager or our privacy contact, with contact details] the same day',
        'don\'t just delete the chat, because that may not delete the data.',
    ])
    para('Nobody will be blamed for reporting a slip. Reporting quickly helps us fix it.')

    doc.add_heading('6. Policy owner and review', level=1)
    bullets([
        'Policy owner: [name and role].',
        'Questions about this policy: [contact].',
        'We review this policy at least every 12 months, and sooner if our tools, our clients\' '
        'requirements or the law change.',
    ])
    para('Tip: teams can add their own short agreement on how they use AI day to day, as long as it fits this policy.', 'Template note')

    doc.save(path)
    return path
