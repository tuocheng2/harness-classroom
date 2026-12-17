# Copyright 2026 科学城春蕾学校 · 信息科技李老师.
# SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
# SPDX-License-Identifier: Zlib
"""Create the self-contained Windows classroom distribution."""

from __future__ import annotations

import argparse
import os
import tempfile
import uuid
import zipfile
from pathlib import Path
from pathlib import PurePosixPath


ROOT = Path(__file__).resolve().parent.parent
PACKAGE_FILES = (
    "\u6559\u5e08\u7aef.exe",
    "LICENSE",
    "NOTICE",
    "AUTHORS.md",
    "teacher/teacher-client.cs",
    "teacher/harness/runtime/node.exe",
    "teacher/classroom-control",
    "student/\u542f\u52a8.exe",
    "student/node.exe",
    "student/launch.mjs",
    "student/plugin.mjs",
    "student/student-launcher.cs",
    "student/package.json",
    "student/package-lock.json",
    "student/node_modules",
)
INSTRUCTIONS = """\
\u4fe1\u606f\u8bfe\u6e38\u620f\u5e73\u53f0 \u00b7 Harness Classroom

\u6559\u5e08\u4f7f\u7528
1. \u5b8c\u6574\u89e3\u538b\u672c\u538b\u7f29\u5305\u3002
2. \u53cc\u51fb\u201c\u6559\u5e08\u7aef.exe\u201d\u3002\u6559\u5e08\u7aef\u4f1a\u81ea\u52a8\u542f\u52a8\u670d\u52a1\u5e76\u6253\u5f00\u63a7\u5236\u53f0\u3002
3. \u5728\u6559\u5e08\u63a7\u5236\u53f0\u914d\u7f6e API \u670d\u52a1\u3001\u6a21\u578b\u548c\u7528\u91cf\uff0c\u518d\u751f\u6210\u5b66\u751f\u7aef\u538b\u7f29\u5305\u3002
4. \u5c06\u751f\u6210\u7684\u5b66\u751f\u7aef\u538b\u7f29\u5305\u53d1\u7ed9\u5b66\u751f\u3002\u5b66\u751f\u89e3\u538b\u540e\u53cc\u51fb\u201c\u542f\u52a8.exe\u201d\u3002

\u5b66\u751f\u4f7f\u7528
\u5b66\u751f\u5728 Harness \u5de5\u4f5c\u53f0\u53f3\u4e0a\u89d2\u8f93\u5165\u59d3\u540d\u548c\u8bfe\u5802\u7801\uff0c\u7b49\u5f85\u6559\u5e08\u6279\u51c6\u3002\u5b8c\u6210\u4f5c\u54c1\u540e\uff0c\u5728\u8bfe\u5802\u9762\u677f\u9009\u62e9\u6587\u4ef6\u5e76\u63d0\u4ea4\u3002

\u8bfe\u5802\u7248\u5df2\u7ecf\u5305\u542b\u6240\u9700\u8fd0\u884c\u65f6\u548c\u4f9d\u8d56\uff0c\u4e0d\u9700\u8981\u53e6\u5916\u5b89\u88c5 Node.js \u6216\u4f7f\u7528\u547d\u4ee4\u884c\u3002
"""


def archive_files(source: Path, relative: str):
    path = source / relative
    if path.is_file():
        yield path, Path(relative).as_posix()
        return
    for current, directories, files in os.walk(path, followlinks=False):
        directories.sort()
        files.sort()
        current_path = Path(current)
        for filename in files:
            file_path = current_path / filename
            if file_path.is_file():
                yield file_path, file_path.relative_to(source).as_posix()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="1.0.1")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()

    output = args.output or ROOT / f"Harness-Classroom-Windows-v{args.version}.zip"
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    for relative in PACKAGE_FILES:
        if not (ROOT / relative).exists():
            raise FileNotFoundError(f"Packaging input missing: {relative}")

    temporary = output.with_name(f".{uuid.uuid4().hex}.zip")
    try:
        with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            for relative in PACKAGE_FILES:
                for source, name in archive_files(ROOT, relative):
                    archive.write(source, name)
            archive.writestr("\u4f7f\u7528\u8bf4\u660e.txt", INSTRUCTIONS)

        with zipfile.ZipFile(temporary) as archive:
            names = set(archive.namelist())
            required = {
                "\u6559\u5e08\u7aef.exe",
                "student/\u542f\u52a8.exe",
                "student/node.exe",
                "teacher/harness/runtime/node.exe",
                "teacher/classroom-control/index.js",
                "student/node_modules/@deepseek-ai/dsh/lib/bin.js",
                "student/node_modules/@deepseek-ai/dsh-web-app/package.json",
                "\u4f7f\u7528\u8bf4\u660e.txt",
            }
            missing = required - names
            if missing:
                raise RuntimeError(f"Generated archive is incomplete: {sorted(missing)}")
            forbidden = []
            for name in names:
                parts = PurePosixPath(name).parts
                normalized = tuple(part.lower() for part in parts)
                if (
                    name.lower() in {"classroom.sqlite", "classroom.json"}
                    or len(normalized) > 1 and normalized[0] in {"teacher", "student"} and normalized[1] == "data"
                    or normalized[:3] == ("teacher", "harness", "home")
                    or any(part == ".env" or part.startswith(".env.") for part in normalized)
                ):
                    forbidden.append(name)
            if forbidden:
                raise RuntimeError(f"Local classroom state found in archive: {forbidden[:10]}")
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)

    size_mib = output.stat().st_size / 1024 / 1024
    print(f"Windows classroom package created: {output} ({size_mib:.1f} MiB)")


if __name__ == "__main__":
    main()
