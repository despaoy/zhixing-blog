"""Opt-in black-box controls, in disposable copies; run from repository root.
Requires Node, git, Python >=3.12, installed Playwright and CHROMIUM_PATH."""
import io, json, os, pathlib, shutil, subprocess, tarfile, tempfile
root = pathlib.Path.cwd()
owner = "953b388088fe4b80217fbbce3bb22be7f71bbc66"
module = pathlib.Path(subprocess.check_output(
    ["node", "-p", "require.resolve('playwright/package.json')"], text=True).strip()).parent.parent
cases = [
    ("pinned-owner", None, None, "import to locate, edit, recheck and native exports 320", "Locator.click: Timeout"),
    ("first-equal-target", "field.setSelectionRange(row.start,row.end)",
     "field.setSelectionRange(src.indexOf(src.slice(row.start,row.end)),src.indexOf(src.slice(row.start,row.end))+row.end-row.start)",
     "import to locate, edit, recheck and native exports 320", "strict occurrence order"),
    ("stale-programmatic-edit", "if(field.value!==src)", "if(false)",
     "fail closed on complexity and encoding", "重新检查"),
]
rows = []
for name, old, new, pattern, diagnostic in cases:
    with tempfile.TemporaryDirectory(prefix="zx27-") as base:
        base = pathlib.Path(base)
        shutil.copytree(root / "tests", base / "tests")
        if old is None:
            tar = subprocess.check_output(["git", "archive", owner, "dist"], cwd=root)
            with tarfile.open(fileobj=io.BytesIO(tar)) as a:
                a.extractall(base, filter="data")
        else:
            shutil.copytree(root / "dist", base / "dist")
            f = base / "dist/article-reference-check.js"
            src = f.read_text()
            assert src.count(old) == 1
            f.write_text(src.replace(old, new))
        r = subprocess.run(["node", "--test", "--test-name-pattern=^reference preflight: " + pattern,
                            "tests/app.test.browser.cjs"], cwd=base, env={**os.environ, "NODE_PATH":str(module)},
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=90)
        assert r.returncode and diagnostic.lower() in r.stdout.lower(), (name, r.returncode, r.stdout[-2000:])
        rows.append({"case":name, "test":pattern, "failure_contains":diagnostic, "exit":r.returncode})
print(json.dumps(rows, ensure_ascii=False, indent=2))
