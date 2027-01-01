from pathlib import Path

# Change layout thresholds only. Artwork, type definitions, and component markup stay intact.
paths = [Path('src/styles.css'), *Path('src/app').rglob('*.css'), Path('src/app/home/compact.ts'), Path('src/app/home/panelSeat.ts')]
changed = []
for p in paths:
    original = p.read_bytes()
    text = original.decode('utf-8')
    text = text.replace('width < 1024px', 'width < 1800px').replace('width >= 1024px', 'width >= 1800px')
    text = text.replace('max-[1024px]', 'max-[1800px]')
    if p.name == 'responsive.css' and p.parent.name in ('auth', 'onboarding'):
        text = text.replace('min-height: 100svh', 'min-height: calc(100svh / var(--stak-zoom, 1))')
    if p.name == 'discover.css':
        text = text.replace('(100svh - 522px)', '(100svh / var(--stak-zoom, 1) - 522px)')
    if text.encode('utf-8') != original:
        p.write_bytes(text.encode('utf-8'))
        changed.append(str(p))
print('Updated sizing thresholds:', changed)
