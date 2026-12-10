from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
ORIGINAL = ROOT / "preview" / "index.html"
REFERENCES = {
    "favicon.ico": "favicon.ico",
    "style.css": "style.css",
    "preview.js": "preview.js",
    "card-media.js": "card-media.js",
    "../miniprogram/lib/geometry.js": "scene/geometry.js",
    "../miniprogram/lib/settings.js": "scene/settings.js",
    "../miniprogram/lib/tree-scene.js": "scene/tree-scene.js",
    "../miniprogram/lib/card-content.js": "scene/card-content.js",
    "../miniprogram/assets/jingle-bells.mp3": "assets/jingle-bells.mp3",
}


class AssetReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if value and (name == "src" or (tag == "link" and name == "href")):
                self.paths.add(value)


def package():
    html = ORIGINAL.read_text(encoding="utf-8")
    parser = AssetReferences()
    parser.feed(html)
    if parser.paths != set(REFERENCES):
        raise ValueError(f"Preview assets changed: {sorted(parser.paths ^ set(REFERENCES))}")

    payload = {}
    for relative, destination in REFERENCES.items():
        source = (ORIGINAL.parent / relative).resolve()
        if not source.is_relative_to(ROOT):
            raise ValueError(f"Asset outside workspace: {relative}")
        payload[destination] = source.read_bytes()
        html = html.replace(f'"{relative}"', f'"{destination}"')
    payload["index.html"] = html.encode("utf-8")

    output = ROOT / ".local" / "cloud-preview"
    output.mkdir(parents=True, exist_ok=True)
    archive = output / "christmas-tree-demo.zip"
    partial = archive.with_suffix(".zip.tmp")
    with ZipFile(partial, "w", ZIP_DEFLATED) as zip_file:
        for name, data in sorted(payload.items()):
            zip_file.writestr(name, data)
    partial.replace(archive)
    print(f"{archive} ({len(payload)} files, {archive.stat().st_size} bytes)")
    return archive


if __name__ == "__main__":
    package()
