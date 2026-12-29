"""Stage the *same* pre-editor dashboard for every external renderer."""
from pathlib import Path
import argparse
import tempfile
import subprocess
import sys

base = Path(__file__).resolve().parents[1]
fixture_revision = '3abc392'

def dashboard(tcger, target):
    """AppPath's sample shim at the comparison baseline, plus upstream iOS views."""
    with tempfile.TemporaryDirectory() as temp:
        stage = Path(temp)
        subprocess.run([sys.executable, base/'ios/stage.py', tcger, stage], check=True)
        shim = subprocess.check_output(
            ['git','show',fixture_revision+':scripts/apps/ios/App.swift'],text=True,cwd=base)
        sections = []
        for name in ['AppTab', 'DashboardView', 'Binder']:
            text = (stage/(name+'.swift')).read_text()
            sections.append('\n'.join(x for x in text.splitlines() if not x.startswith('import ')).strip())
        sections.append(shim[shim.index('struct CollectionCard: '):].strip())
        source = 'import UIKit\nimport SwiftUI\n'+'\n\n'.join(sections)+'\n#Preview { TCGerRoot() }\n'
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(source)

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tcger',type=Path,default=Path('.sources/mobile/tcger/mobile-apps/ios/TCGer/TCGer'))
    parser.add_argument('--output',type=Path,default=Path('dist/new/applets/TCGer.swift'))
    args=parser.parse_args()
    dashboard(args.tcger,args.output)
