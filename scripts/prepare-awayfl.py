"""Install a pinned AwayFL build and supply the missing FlashVars getter."""
import io
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

REVISION = "afeb360cded781630270bc0b0ae171e5a3d715d3"
GETTER = 'return Ot.throwPIR("playerglobals/display/LoaderInfo","get parameters",""),this.sec.createArrayUnsafe([])'
PATCH = """
const parameters = this.sec.createArrayUnsafe([]);
for (const [name, value] of Object.entries(window.socialfrenFlashVars || {})) {
    parameters.axSetPublicProperty(name, String(value));
}
return parameters;
""".strip()


def patch_runtime(source):
    if source.count(GETTER) != 1:
        raise ValueError("The pinned AwayFL FlashVars getter was not found exactly once")
    return source.replace(GETTER, PATCH)


def main():
    url = f"https://codeload.github.com/awayfl/awayfl-embed/zip/{REVISION}"
    with urlopen(url, timeout=40) as response:
        archive = ZipFile(io.BytesIO(response.read()))
    prefix = f"awayfl-embed-{REVISION}/dist/"
    with TemporaryDirectory(dir=".") as directory:
        output = Path(directory) / "away-player"
        for entry in archive.namelist():
            if not entry.startswith(prefix) or entry.endswith("/"):
                continue
            name = entry.removeprefix(prefix)
            if name not in {"runtime.js", "loader.js"} and not name.startswith("assets/"):
                continue
            path = output / name
            path.parent.mkdir(parents=True, exist_ok=True)
            content = archive.read(entry)
            if name == "runtime.js":
                content = patch_runtime(content.decode()).encode()
            path.write_bytes(content)
        if not all((output / name).is_file() for name in ("runtime.js", "loader.js")):
            raise ValueError("AwayFL archive is incomplete")
        target = Path("away-player")
        if target.exists():
            import shutil
            shutil.rmtree(target)
        output.rename(target)


if __name__ == "__main__":
    main()
