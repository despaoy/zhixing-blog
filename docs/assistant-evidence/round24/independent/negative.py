"""Temporary copies only; ensure the independent gates reject known regressions."""
import json, sys, pathlib, tempfile, shutil, subprocess
here=pathlib.Path(__file__).resolve().parent; current=pathlib.Path(sys.argv[1]).resolve()
for change,probe,line,sub,expected in [
    ('pretty-raw-silently-normalized','format-diff','if (typeof raw !== "string") return;',
     'if (typeof raw !== "string") return; try{raw=JSON.stringify(JSON.parse(raw));}catch{}','assert b==raw'),
    ('payload-substituted-for-canonical','current-malformed','return {authority,current,legacy:raw,legacyUnavailable};',
     'return {authority,current:(raw??current),legacy:raw,legacyUnavailable};','assert re.search'),
]:
    with tempfile.TemporaryDirectory() as td:
        root=pathlib.Path(td)/'dist';shutil.copytree(current,root);target=root/'draft-store.js'
        before=target.read_text();assert before.count(line)==1;target.write_text(before.replace(line,sub))
        for kind in ('notes','articles'):
            ret=subprocess.run([sys.executable,str(here/'boundaries.py'),str(root),kind,probe],capture_output=True,text=True)
            assert ret.returncode!=0 and 'AssertionError' in ret.stderr and expected in ret.stderr, (change,kind,ret.stdout[-350:],ret.stderr[-550:])
            print(json.dumps({'mutation':change,'kind':kind,'case':probe,'rejectedBy':expected,'observed':'AssertionError'}),flush=True)
