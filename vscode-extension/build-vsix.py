import json
import os
import shutil
import zipfile
from pathlib import Path

EXT_DIR = Path(__file__).resolve().parent
LAB_ROOT = EXT_DIR.parent
BUNDLED = EXT_DIR / "bundled"

# Sync android-sdk/src and ornekler into bundled/ so the VSIX is 100% self-contained
if BUNDLED.exists():
    shutil.rmtree(BUNDLED)
shutil.copytree(LAB_ROOT / "android-sdk" / "src", BUNDLED / "android-sdk" / "src")
shutil.copytree(LAB_ROOT / "ornekler", BUNDLED / "ornekler")

pkg = json.loads((EXT_DIR / "package.json").read_text(encoding="utf-8"))
publisher = pkg["publisher"]
name = pkg["name"]
version = pkg["version"]
display_name = pkg["displayName"]
description = pkg["description"]
engine = pkg["engines"]["vscode"]

vsix_path = EXT_DIR / f"{name}-{version}.vsix"

content_types = """<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".js" ContentType="application/javascript"/>
  <Default Extension=".java" ContentType="text/plain"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".svg" ContentType="image/svg+xml"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
</Types>
"""

manifest = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="{name}" Version="{version}" Publisher="{publisher}"/>
    <DisplayName>{display_name}</DisplayName>
    <Description xml:space="preserve">{description}</Description>
    <Categories>Programming Languages,Education,Visualization</Categories>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{engine}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
  </Assets>
</PackageManifest>
"""

SKIP_NAMES = {"build-vsix.py"}

with zipfile.ZipFile(vsix_path, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.writestr("[Content_Types].xml", content_types)
    zf.writestr("extension.vsixmanifest", manifest)
    for root, dirs, files in os.walk(EXT_DIR):
        dirs[:] = [d for d in dirs if d not in {".git", "node_modules", "__pycache__"}]
        for fname in files:
            if fname in SKIP_NAMES or fname.endswith(".vsix"):
                continue
            fpath = Path(root) / fname
            rel = fpath.relative_to(EXT_DIR).as_posix()
            zf.write(fpath, f"extension/{rel}")

print(f"VSIX_BUILT: {vsix_path} ({vsix_path.stat().st_size} bytes)")
