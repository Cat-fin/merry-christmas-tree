import json
import sys
from pathlib import Path
from zipfile import ZipFile

sys.dont_write_bytecode = True
from package_web_preview import ROOT, package


def build():
    archive = package()
    output = ROOT / ".local" / "cloud-site"
    output.mkdir(parents=True, exist_ok=True)
    with ZipFile(archive) as source:
        for name in source.namelist():
            destination = output / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(source.read(name))

    dependency = ROOT / ".local" / "cloud-tools" / "node_modules" / "qrcode-generator"
    version = json.loads((dependency / "package.json").read_text(encoding="utf-8"))["version"]
    if version != "2.0.4":
        raise ValueError(f"Expected qrcode-generator 2.0.4, found {version}")
    root = output / "index.html"
    html = root.read_text(encoding="utf-8")
    marker = '<script src="preview.js"></script>'
    if html.count(marker) != 1:
        raise ValueError("Preview script entry changed")
    prefix = '<script src="qrcode.js"></script>\n  <script src="cloud.js"></script>\n  '
    root.write_text(html.replace("圣诞祝福树 · 交互小样", "圣诞祝福树").replace(marker, prefix + marker), encoding="utf-8")
    (output / "qrcode.js").write_bytes((dependency / "dist" / "qrcode.js").read_bytes())
    for name in ["cloud.js", "THIRD_PARTY_NOTICES.txt"]:
        (output / name).write_bytes((ROOT / "web" / name).read_bytes())
    print(f"Cloud assets: {output} ({sum(file.is_file() for file in output.rglob('*'))} files)")


if __name__ == "__main__":
    build()
