"""Bake the Natural Earth coastline into the globe texture (run once, commit the result).

    python frontend/scripts/make_globe_texture.py

Reads public/globe/earth-night.jpg and public/globe/land-50m.json (TopoJSON) and writes
public/globe/earth-night-coast.jpg. Doing this offline keeps the browser from tessellating
or drawing ~100k coastline vertices at page load, which froze the hero.
Needs Pillow (pip install pillow).
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw

GLOBE = Path(__file__).resolve().parent.parent / "public" / "globe"


def decode_arcs(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return arcs


def ring_points(ring, arcs):
    pts = []
    for idx in ring:
        seg = arcs[idx] if idx >= 0 else arcs[~idx][::-1]
        pts.extend(seg if not pts else seg[1:])
    return pts


def main():
    topo = json.loads((GLOBE / "land-50m.json").read_text(encoding="utf-8"))
    arcs = decode_arcs(topo)
    img = Image.open(GLOBE / "earth-night.jpg").convert("RGB")
    w, h = img.size
    fill = Image.new("RGBA", img.size, (0, 0, 0, 0))
    fd = ImageDraw.Draw(fill)
    line = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(line)
    px = lambda lng, lat: ((lng + 180) / 360 * w, (90 - lat) / 180 * h)  # noqa: E731
    geoms = topo["objects"]["land"]
    geoms = geoms["geometries"] if geoms["type"] == "GeometryCollection" else [geoms]
    for g in geoms:
        polys = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]
        for poly in polys:
            for i, ring in enumerate(poly):
                pts = [px(lng, lat) for lng, lat in ring_points(ring, arcs)]
                if len(pts) < 3:
                    continue
                # An edge that jumps across the antimeridian would draw a line across the whole
                # map. It has no length on the sphere, so break the outline there and skip the fill.
                jumps = [k for k in range(1, len(pts)) if abs(pts[k][0] - pts[k - 1][0]) > w / 2]
                if i == 0 and not jumps:
                    fd.polygon(pts, fill=(90, 140, 220, 26))
                start = 0
                for k in jumps + [len(pts)]:
                    if k - start >= 2:
                        ld.line(pts[start:k], fill=(125, 211, 252, 150), width=2)
                    start = k
    out = Image.alpha_composite(Image.alpha_composite(img.convert("RGBA"), fill), line).convert("RGB")
    out.save(GLOBE / "earth-night-coast.jpg", quality=88)
    print("wrote", GLOBE / "earth-night-coast.jpg", out.size)


if __name__ == "__main__":
    main()
