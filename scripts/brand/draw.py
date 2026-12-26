"""Draws the Kloster crew: the logo and one helper for each way of working.

Run from the repository root: python scripts/brand/draw.py
docs/design/brand.md says where each picture is used and how to renew the icons of the app.
"""

import itertools
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IDS = itertools.count()
# Hood, its shade, dark face and outline, light face, lamp.
M, SH, D, L, A = "#FFE394", "#D99A3D", "#2A1B12", "#FFF8E8", "#FF6B4A"
# New Year: cap, its shade, snow, fir.
CAP, CAP_SH, SNOW, FIR = "#E5473B", "#B5302B", "#FFFFFF", "#2F8F63"


def p(d, c):
    return f'<path d="{d}" fill="{c}"/>'


def s(d, w, c):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def figure(w, h, eyes, mouth, arms, tip="curl", prop="", head=False, small=False, lean=0, winter=False):
    r = w / 2
    t = 200 - h
    i = f"b{next(IDS)}"
    T = {
        "curl": (
            f"C{r * 0.1} {t - 26} {r * 0.95} {t - 34} {r * 1.15} {t - 4} {r * 0.95} {t - 10} {r * 0.7} {t - 6} {r * 0.62} {t + 10}",
            (r * 1.17, t + 3),
        ),
        "up": (
            f"C{-r * 0.1} {t - 14} {r * 0.02} {t - 34} {-r * 0.02} {t - 44} {r * 0.3} {t - 30} {r * 0.45} {t - 10} {r * 0.62} {t + 10}",
            (-r * 0.02, t - 50),
        ),
        "back": (
            f"C{-r * 0.4} {t - 34} {-r * 1.1} {t - 34} {-r * 1.5} {t - 12} {-r * 1.1} {t - 16} {-r * 0.9} {t - 4} {-r * 0.72} {t + 14}",
            (-r * 1.55, t - 4),
        ),
    }
    q, (ex, ey) = T[tip]
    bot = 200
    k = min(20, r * 0.45)
    if tip == "back":
        body = f"M{r} {t + r}V{bot - k}Q{r} {bot} {r - k} {bot}H{-r + k}Q{-r} {bot} {-r} {bot - k}V{t + r}C{-r} {t + r * 0.6} {-r * 0.86} {t + r * 0.35} {-r * 0.72} {t + 14}C{-r * 0.9} {t - 4} {-r * 1.1} {t - 16} {-r * 1.5} {t - 12}C{-r * 1.1} {t - 34} {-r * 0.4} {t - 34} 0 {t}C{r * 0.6} {t} {r} {t + r * 0.45} {r} {t + r}Z"
    else:
        body = f"M{-r} {t + r}C{-r} {t + r * 0.45} {-r * 0.6} {t} {-r * 0.2} {t} {q}C{r * 0.86} {t + r * 0.3} {r} {t + r * 0.6} {r} {t + r}V{bot - k}Q{r} {bot} {r - k} {bot}H{-r + k}Q{-r} {bot} {-r} {bot - k}Z"
    fy = t + r * 0.98
    fw = r * 0.78
    fh = r * 0.62
    o = ""
    if not head:
        o += (
            f'<ellipse cx="0" cy="213" rx="{r * 1.05}" ry="5" fill="#000" opacity=".25"/>'
            + "".join(
                f'<rect x="{x - 9}" y="194" width="20" height="18" rx="8" fill="{D}"/>'
                for x in (-r * 0.42, r * 0.38)
            )
        )
    o += f'<path d="{body}" fill="{D}" stroke="{D}" stroke-width="{12 if small else 8}" stroke-linejoin="round"/><circle cx="{ex}" cy="{ey}" r="{(13 if small else 8.5) + (6 if small else 4)}" fill="{D}"/>'
    o += (
        f'<clipPath id="{i}"><path d="{body}"/></clipPath>'
        + p(body, SH)
        + f'<g clip-path="url(#{i})"><g transform="translate({-r * 0.2} -4)">'
        + p(body, M)
        + "</g>"
        + (
            ""
            if head
            else s(
                f"M{-r} {min(fy + fh + 18, 186)}Q0 {min(fy + fh + 18, 186) + 9} {r} {min(fy + fh + 18, 186)}",
                5,
                L,
            )
        )
        + "</g>"
    )
    if winter:
        # The cap covers the hood down to the brow; its fur edge goes over the top of the face.
        brow = fy - fh
        o += (
            f'<clipPath id="{i}c"><rect x="-200" y="-80" width="400" height="{brow + 80}"/></clipPath>'
            f'<g clip-path="url(#{i}c)">{p(body, CAP_SH)}<g clip-path="url(#{i})">'
            f'<g transform="translate({-r * 0.2} -4)">{p(body, CAP)}</g></g></g>'
        )
    o += f'<rect x="{-fw - 4}" y="{fy - fh - 4}" width="{2 * fw + 8}" height="{2 * fh + 8}" rx="{fh + 4}" fill="{SH}"/><rect x="{-fw}" y="{fy - fh}" width="{2 * fw}" height="{2 * fh}" rx="{fh}" fill="{D}"/>'
    if winter:
        fur = 22 if small else max(13, r * 0.26)
        o += (
            f'<rect x="{-r - 3}" y="{brow - fur * 0.75}" width="{2 * r + 6}" height="{fur}" '
            f'rx="{fur / 2}" fill="{SNOW}" stroke="{D}" stroke-width="{6 if small else 4}"/>'
        )
    g = r * 0.34
    e = r * 0.17 * (1.35 if small else 1)
    y = fy - r * 0.08
    E = {
        "open": "".join(s(f"M{x} {y - r * 0.17}V{y + r * 0.1}", e * 1.15, L) for x in (-g, g)),
        "odd": s(f"M{-g} {y - r * 0.27}V{y + r * 0.08}", e * 1.25, L)
        + s(f"M{g} {y - r * 0.05}V{y + r * 0.06}", e * 1.15, L),
        "happy": "".join(
            s(f"M{x - e} {y + r * 0.05}Q{x} {y - r * 0.28} {x + e} {y + r * 0.05}", e * 0.8, L)
            for x in (-g, g)
        ),
        "flat": "".join(s(f"M{x - e * 0.8} {y}H{x + e * 0.8}", e * 0.9, L) for x in (-g, g)),
        # mark-face.tsx draws the eyes over this picture, so that they can blink.
        "none": "",
    }
    o += E[eyes]
    my = fy + r * 0.3
    if not small:
        o += {
            "grin": p(
                f"M{-r * 0.24} {my - r * 0.06}H{r * 0.24}Q{r * 0.2} {my + r * 0.2} 0 {my + r * 0.2}T{-r * 0.24} {my - r * 0.06}Z",
                L,
            ),
            "smile": s(f"M{-r * 0.18} {my}Q0 {my + r * 0.14} {r * 0.18} {my}", e * 0.5, L),
            "o": f'<ellipse cx="0" cy="{my + r * 0.04}" rx="{r * 0.08}" ry="{r * 0.1}" fill="{L}"/>',
            "side": s(f"M{-r * 0.05} {my + r * 0.05}L{r * 0.2} {my - r * 0.02}", e * 0.5, L),
            "": "",
        }[mouth]
    ra = 8.5 if not small else 13
    o += f'<circle cx="{ex}" cy="{ey}" r="{ra}" fill="{SNOW if winter else A}"/>'
    if not head:
        ay = min(fy + fh + 16, 184)
        for sg, (dx, dy) in zip((-1, 1), arms):
            x0 = sg * (r - 3)
            hx, hy = x0 + sg * dx, ay + dy
            o += s(f"M{x0 + sg * 5} {ay + dy * 0.2}L{hx} {hy}", 19, D) + s(
                f"M{x0} {ay}L{hx} {hy}", 13, SH
            )
            if sg == 1:
                o += f'<g transform="translate({hx} {hy})">{prop}</g>'
            o += f'<circle cx="{hx}" cy="{hy}" r="7" fill="{D}"/>'
    return f'<g transform="rotate({lean} 0 205)">{o}</g>'


MAGNIFIER = (
    s("M0 0L9-14", 12, D)
    + f'<circle cx="17" cy="-27" r="14" fill="none" stroke="{D}" stroke-width="12"/>'
    + s("M0 0L9-14", 6, A)
    + f'<circle cx="17" cy="-27" r="14" fill="{L}" fill-opacity=".25" stroke="{A}" stroke-width="5"/>'
)
PENCIL = (
    f'<g transform="rotate(24)"><path d="M-6-52H6V8L0 22L-6 8Z" fill="{D}" stroke="{D}" stroke-width="7" stroke-linejoin="round"/><rect x="-6" y="-44" width="12" height="52" fill="{A}"/><rect x="-6" y="-52" width="12" height="9" rx="3" fill="{L}"/>'
    + p("M-6 8H6L0 22Z", L)
    + p("M-2.500 16H2.500L0 22Z", D)
    + "</g>"
)
HAMMER = f'<g transform="rotate(16)"><path d="M-15-53H15V-40H0V4V-40H-15Z" fill="{D}" stroke="{D}" stroke-width="13" stroke-linejoin="round"/><rect x="-3.500" y="-40" width="7" height="46" rx="3" fill="{A}"/><rect x="-18" y="-56" width="36" height="19" rx="5" fill="#C9CEDA"/></g>'
ASK = dict(w=74, h=168, eyes="odd", mouth="o", arms=[(12, 16), (18, -6)], tip="up", prop=MAGNIFIER)
EDIT = dict(
    w=122, h=118, eyes="flat", mouth="side", arms=[(14, 12), (20, -2)], tip="curl", prop=PENCIL
)
AGENT = dict(
    w=84,
    h=96,
    eyes="open",
    mouth="grin",
    arms=[(16, -24), (18, -22)],
    tip="back",
    prop=HAMMER,
    lean=5,
)
HEAD = dict(w=122, h=118, mouth="grin", arms=None, tip="curl", head=True, eyes="open")


def picture(box, content):
    text = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}">{content}</svg>\n'
    return re.sub(r"-?\d+\.\d{3,}", lambda n: f"{float(n[0]):.2f}".rstrip("0").rstrip("."), text)


def at(x, content):
    return f'<g transform="translate({x} 0)">{content}</g>'


def crew(winter=False):
    return "".join(
        at(x, figure(**who, winter=winter)) for x, who in ((-140, ASK), (172, AGENT), (0, EDIT))
    )


BULBS = (A, "#FFC94D", "#4FB6C9", "#5DBB7B")


def garland():
    """One tile of the string of lights. It repeats to the right without a seam."""
    o = s("M0 4Q60 26 120 4Q180 26 240 4", 2, "#4E7B66")
    for n, x in enumerate((15, 45, 75, 105, 135, 165, 195, 225)):
        u = (x % 120) / 120
        y = 4 + 44 * u * (1 - u)
        o += (
            f'<rect x="{x - 2.5}" y="{y - 1}" width="5" height="5" rx="1" fill="#4E7B66"/>'
            f'<ellipse cx="{x}" cy="{y + 9}" rx="4.500" ry="6" fill="{BULBS[n % 4]}"/>'
        )
    return o


def drift():
    """Snow that lies on an edge. The tile repeats too."""
    return p("M0 16V9C20 2 38 4 58 8S98 13 120 6S168 1 190 6S226 12 240 9V16Z", SNOW)


def tree():
    """A fir with the lamp of the hood on its tip."""
    o = f'<rect x="-7" y="186" width="14" height="22" rx="3" fill="{D}"/>'
    rows = "M0 92L30 132H18L42 166H26L52 198H-52L-26 166H-42L-18 132H-30Z"
    o += f'<path d="{rows}" fill="{FIR}" stroke="{D}" stroke-width="8" stroke-linejoin="round"/>' + p(
        rows, FIR
    )
    for n, (x, y) in enumerate(((-6, 122), (12, 146), (-18, 158), (24, 184), (-4, 180), (-32, 188))):
        o += f'<circle cx="{x}" cy="{y}" r="5" fill="{BULBS[n % 3]}"/>'
    return o + f'<circle cx="0" cy="88" r="13" fill="{D}"/><circle cx="0" cy="88" r="9" fill="{A}"/>'


PICTURES = {
    "kloster-mark.svg": lambda: picture("-70 44 164 164", figure(small=True, **HEAD)),
    "brand/head.svg": lambda: picture("-70 44 164 164", figure(**HEAD)),
    "brand/crew.svg": lambda: picture("-206 -42 486 264", crew()),
    "brand/ask.svg": lambda: picture("-62 -42 160 264", figure(**ASK)),
    "brand/edit.svg": lambda: picture("-90 44 200 178", figure(**EDIT)),
    "brand/agent.svg": lambda: picture("-90 46 200 176", figure(**AGENT)),
    "brand/winter/mark.svg": lambda: picture(
        "-70 44 164 164", figure(small=True, winter=True, **HEAD)
    ),
    "brand/winter/crew.svg": lambda: picture(
        "-206 -42 596 264", at(326, tree()) + crew(winter=True)
    ),
    "brand/winter/ask.svg": lambda: picture("-62 -42 160 264", figure(winter=True, **ASK)),
    "brand/winter/edit.svg": lambda: picture("-90 44 200 178", figure(winter=True, **EDIT)),
    "brand/winter/agent.svg": lambda: picture("-90 46 200 176", figure(winter=True, **AGENT)),
    "brand/winter/garland.svg": lambda: picture("0 0 240 34", garland()),
    "brand/winter/drift.svg": lambda: picture("0 0 240 16", drift()),
    "brand/mark-base.svg": lambda: picture(
        "-70 44 164 164", figure(small=True, **{**HEAD, "eyes": "none"})
    ),
    "brand/winter/mark-base.svg": lambda: picture(
        "-70 44 164 164", figure(small=True, winter=True, **{**HEAD, "eyes": "none"})
    ),
}

if __name__ == "__main__":
    for name, draw in PICTURES.items():
        text = draw()
        for app in ("desktop", "site"):
            file = ROOT / "apps" / app / "public" / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(text, encoding="utf8", newline="\n")
