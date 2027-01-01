from pathlib import Path
import ast
root = Path(__file__).resolve().parents[3] / 'src'
source = Path(__file__).with_name('content_wrappers.py').read_text(encoding='utf-8')
tree = ast.parse(source)
changes = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'changes' for t in n.targets))
for file, replacements in changes.items():
    path = root / file
    text = path.read_bytes().decode('utf-8')
    for old, new in reversed(replacements):
        text = text.replace(new, old)
    path.write_bytes(text.encode('utf-8'))
print('Reversed only the exact content_wrappers.py replacements.')
