# Figures pieds-noirs et navajos
import math
F = {}

def boy(x, y, k=1.0, girl=False):
    # tête sur l'étoile (x, y)
    t = f'translate({x} {y}) scale({k})'
    hair = '<path class="o d" d="M-15 -8 C-20 15 -18 40 -12 55 L-6 54 C-10 35 -10 15 -8 0 Z M15 -8 C20 15 18 40 12 55 L6 54 C10 35 10 15 8 0 Z"/>' if girl else '<path class="o c" d="M4 -16 L14 -46 L18 -44 L10 -14 Z"/>'
    body = ('<path class="o a" d="M-12 16 C-30 50 -34 85 -36 110 L36 110 C34 85 30 50 12 16 Z"/><path class="t" d="M-30 100 l6 -10 l6 10 l6 -10 l6 10 l6 -10 l6 10 l6 -10 l6 10 l6 -10 l6 10"/>' if girl else
            '<path class="o a" d="M-14 16 C-22 40 -20 65 -16 80 L16 80 C20 65 22 40 14 16 Z"/><path class="o a" d="M-14 80 L-16 120 L-4 120 L-2 82 Z M2 82 L4 120 L16 120 L14 80 Z"/><path class="t" d="M-16 50 L16 50 M-12 60 l4 6 l4 -6 l4 6 l4 -6 l4 6"/>')
    return f'<g transform="{t}">{body}<circle class="o r" cx="0" cy="0" r="16"/>{hair}<path class="o d" d="M-16 -6 L16 -6 L16 0 L-16 0 Z"/></g>'

F['blackfoot:001'] = boy(787, 324) + boy(840, 453) + boy(668, 567) + boy(581, 491) + boy(446, 518) + boy(345, 532) + boy(211, 654) + boy(318, 512, 0.75, True) + '''
<g transform="translate(830 760)">
<path class="o b" d="M-120 120 C-140 40 -110 -60 -40 -110 C0 -135 50 -120 70 -80 C100 -20 100 60 80 120 Z"/>
<path class="sh" d="M80 120 C100 60 100 -20 70 -80 C60 -40 50 40 20 120 Z"/>
<path class="o c" d="M-40 -110 C-50 -160 -20 -190 15 -185 C50 -180 60 -150 50 -120 C30 -100 -10 -95 -40 -110 Z"/>
<path class="o d" d="M-30 -175 C-40 -195 -20 -205 -10 -188 Z M30 -182 C35 -202 55 -198 50 -178 Z"/>
<path class="o d" d="M-30 -130 C-20 -120 -5 -122 0 -132 C-10 -140 -22 -140 -30 -130 Z"/><circle cx="-5" cy="-160" r="4" fill="#111"/>
<path class="o a" d="M-60 -60 C-110 -100 -140 -150 -150 -200 L-130 -205 C-115 -160 -90 -120 -45 -85 Z M40 -60 C80 -110 100 -160 100 -210 L120 -208 C122 -150 100 -100 60 -50 Z"/>
<path class="f" d="M-152 -200 l-8 -14 M-146 -203 l-2 -16 M-138 -205 l4 -15 M98 -212 l-6 -14 M106 -213 l2 -16 M114 -212 l8 -13"/>
<path class="t" d="M-90 0 q10 10 20 0 q10 10 20 0 M-80 50 q10 10 20 0 q10 10 20 0 M-20 -40 q10 10 20 0 q10 10 20 0"/>
</g>
'''

def tipi(cx, base, apex, w, designs=True):
    x0, x1 = cx - w / 2, cx + w / 2
    s = f'''<path class="o c" d="M{x0} {base} L{cx} {apex} L{x1} {base} C{cx+w*0.2:.0f} {base+18} {cx-w*0.2:.0f} {base+18} {x0} {base} Z"/>
<path class="sh" d="M{cx} {apex} L{x1} {base} C{cx+w*0.2:.0f} {base+18} {cx+w*0.05:.0f} {base+18} {cx+w*0.08:.0f} {base+12} Z"/>
<path class="f" d="M{cx-30} {apex-60} L{cx+12} {apex+40} M{cx+30} {apex-60} L{cx-12} {apex+40} M{cx} {apex-70} L{cx} {apex+30}"/>
<path class="o d" d="M{cx-35} {base+8} C{cx-38} {base-80} {cx+38} {base-80} {cx+35} {base+8} Z"/>'''
    if designs:
        y1 = apex + (base - apex) * 0.62; y2 = apex + (base - apex) * 0.72
        hw1 = w / 2 * 0.62; hw2 = w / 2 * 0.72
        s += f'<path class="o d" d="M{cx-hw1:.0f} {y1:.0f} L{cx+hw1:.0f} {y1:.0f} L{cx+hw2:.0f} {y2:.0f} L{cx-hw2:.0f} {y2:.0f} Z"/>'
        for k in range(-3, 4):
            s += f'<circle class="t" cx="{cx + k * hw1 / 3.6:.0f}" cy="{(y1+y2)/2:.0f}" r="7"/>'
        ys = apex + (base - apex) * 0.25
        s += f'<path class="o r" d="M{cx-28} {ys+20} C{cx-30} {ys-20} {cx+30} {ys-20} {cx+28} {ys+20} Z"/><path class="t" d="M{cx-20} {ys+30} l10 15 l10 -15 l10 15 l10 -15"/>'
    return s

F['blackfoot:002'] = tipi(512, 690, 300, 330) + boy(709, 184, 1.6) + boy(315, 840, 1.6)

# Doigts de l'Homme-Araignée : une main dont les doigts suivent les chaînes d'étoiles d'Hercule
def finger(pts, w0=34, w1=16):
    d = 'M' + ' L'.join(f'{x} {y}' for x, y in pts)
    return f'<path d="{d}" fill="none" stroke="#f7f1e4" stroke-width="{w0+6}" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="url(#g2)" stroke-width="{w0}" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="#cfc6b4" stroke-width="{w1}" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>'
F['blackfoot:003'] = (
    finger([(773, 680), (733, 643), (606, 495), (551, 400), (475, 243)]) +
    finger([(773, 680), (733, 643), (672, 478), (655, 357), (677, 293), (712, 216), (750, 233)], 30) +
    finger([(773, 680), (556, 597), (498, 576), (441, 549), (402, 521)], 30) +
    finger([(773, 680), (379, 647), (291, 638), (198, 649), (184, 690)], 28) +
    finger([(773, 680), (563, 774)], 40) + '''
<path class="o b" d="M700 600 C760 570 860 600 880 680 C895 760 840 820 770 815 C700 808 660 750 670 690 C675 650 685 620 700 600 Z"/>
<path class="sh" d="M880 680 C895 760 840 820 770 815 C820 790 850 740 850 680 Z"/>
<path class="t" d="M700 690 C740 700 790 700 830 690 M710 730 C750 745 800 745 840 730"/>
<path class="o a" d="M800 800 C820 860 840 920 860 1000 L960 1000 C930 920 900 850 880 780 Z"/>
<path class="f" d="M475 243 C470 330 480 420 500 520 M750 233 C760 300 770 380 760 440 M402 521 C400 600 410 700 430 800 M184 690 C190 760 200 840 230 930" stroke-width="1.5"/>
<path class="f" d="M430 800 C460 820 470 850 470 880 M470 880 C455 900 450 930 460 960" stroke-width="1.5"/>
<path class="o c" d="M445 955 C440 930 470 920 480 945 C482 970 450 975 445 955 Z"/>
<path class="o a" d="M450 960 C440 985 460 1010 470 1024 L490 1024 C480 1000 478 980 476 962 Z"/>
''')

# Hutte de l'Homme-Araignée : le cercle de pierres (Couronne boréale) et le tipi
F['blackfoot:004'] = tipi(510, 690, 240, 380) + ''.join(
    f'<path class="o r" d="M{x-34} {y+4} C{x-36} {y-22} {x+30} {y-28} {x+36} {y-2} C{x+38} {y+20} {x-30} {y+24} {x-34} {y+4} Z"/><path class="t" d="M{x-20} {y+8} C{x-5} {y} {x+12} {y+2} {x+24} {y+10}"/>'
    for x, y in [(724, 224), (840, 444), (695, 685), (517, 728), (365, 750), (189, 666), (790, 330), (780, 580), (610, 718), (270, 720)])

# --- Navajos : style des peintures de sable (bandes ornées, têtes carrées, plumes) ---
def band(pts, w=26):
    d = 'M' + ' L'.join(f'{x} {y}' for x, y in pts)
    s = f'<path d="{d}" fill="none" stroke="#f7f1e4" stroke-width="{w+6}" stroke-linejoin="round" stroke-linecap="square"/><path d="{d}" fill="none" stroke="url(#g2)" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="square"/>'
    # zigzag intérieur
    z = []
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        L = math.hypot(x2 - x1, y2 - y1); n = max(2, int(L // 16))
        nx, ny = -(y2 - y1) / L * w * 0.28, (x2 - x1) / L * w * 0.28
        for k in range(n + 1):
            t = k / n; sg = 1 if k % 2 else -1
            z.append(f'{x1 + (x2 - x1) * t + nx * sg:.0f} {y1 + (y2 - y1) * t + ny * sg:.0f}')
    return s + f'<path class="t" d="M{" L".join(z)}" stroke="#2a2620" opacity="0.7"/>'

def yei_head(x, y, r=46, female=False):
    s = f'<path class="o c" d="M{x-r} {y-r} L{x+r} {y-r} L{x+r} {y+r} L{x-r} {y+r} Z"/>'
    s += f'<path class="o d" d="M{x-r} {y+r*0.2:.0f} L{x+r} {y+r*0.2:.0f} L{x+r} {y+r*0.45:.0f} L{x-r} {y+r*0.45:.0f} Z"/>'
    s += f'<path class="t" d="M{x-r*0.5:.0f} {y-r*0.2:.0f} l{r*0.25:.0f} 0 M{x+r*0.25:.0f} {y-r*0.2:.0f} l{r*0.25:.0f} 0 M{x} {y+r*0.6:.0f} l0 {r*0.3:.0f}"/>'
    if female:
        s += f'<path class="o d" d="M{x-r-10} {y-r} C{x-r-30} {y} {x-r-20} {y+r} {x-r-6} {y+r+30} M{x+r+10} {y-r} C{x+r+30} {y} {x+r+20} {y+r} {x+r+6} {y+r+30}" fill="none" stroke="#f7f1e4" stroke-width="10"/>'
    for k in range(-2, 3):
        s += f'<path class="o a" d="M{x+k*r*0.4:.0f} {y-r} L{x+k*r*0.55-8:.0f} {y-r-60} L{x+k*r*0.55+8:.0f} {y-r-62} Z"/>'
    return s

def rattle(x, y):
    return f'<path class="o r" d="M{x-18} {y} C{x-20} {y-30} {x+20} {y-30} {x+18} {y} C{x+16} {y+18} {x-16} {y+18} {x-18} {y} Z"/><path class="f" d="M{x} {y+16} L{x} {y+48}"/>'

F['navajo:001'] = (
    band([(350, 504), (436, 504), (577, 431)], 70) +
    band([(577, 431), (734, 358), (765, 332), (805, 285)], 30) +
    band([(577, 431), (592, 514), (661, 507), (755, 508), (809, 521)], 30) +
    band([(592, 514), (479, 560), (404, 586), (329, 672), (265, 782)], 26) +
    band([(404, 586), (350, 504), (272, 323)], 26) +
    yei_head(232, 540) + rattle(272, 300) + rattle(255, 805) +
    ''.join(f'<path class="o c" d="M{x} {y-14} L{x+5} {y-5} L{x+14} {y} L{x+5} {y+5} L{x} {y+14} L{x-5} {y+5} L{x-14} {y} L{x-5} {y-5} Z"/>' for x, y in [(436, 504), (577, 431), (350, 504)]))

F['navajo:002'] = (
    '<path class="o b" d="M420 500 L600 520 L700 760 L380 760 Z"/><path class="sh" d="M600 520 L700 760 L620 760 Z"/>'
    '<path class="t" d="M400 620 L650 620 M392 680 L676 680 M405 640 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15 l15 -15 l15 15"/>' +
    band([(406, 381), (484, 507), (597, 531)], 60) +
    band([(597, 531), (838, 465)], 26) + band([(406, 381), (368, 432), (349, 466), (184, 521)], 26) +
    band([(533, 635), (417, 509)], 18) + band([(533, 635), (734, 754)], 18) +
    yei_head(330, 330, 42, True) +
    '<path class="o a" d="M380 760 L380 820 L420 820 L420 760 Z M660 760 L660 820 L700 820 L700 760 Z"/>' + rattle(850, 440))

# Dilyéhé : les Pléiades, au-dessus du maïs qu'il faut avoir semé avant leur coucher, dans l'arc-en-ciel gardien
star4 = lambda x, y, r: f'<path class="o c" d="M{x} {y-r} L{x+r*0.25:.0f} {y-r*0.25:.0f} L{x+r} {y} L{x+r*0.25:.0f} {y+r*0.25:.0f} L{x} {y+r} L{x-r*0.25:.0f} {y+r*0.25:.0f} L{x-r} {y} L{x-r*0.25:.0f} {y-r*0.25:.0f} Z"/>'
F['navajo:005'] = (''.join(star4(x, y, 26) for x, y in [(483, 537), (373, 551), (653, 534), (558, 582), (631, 433), (372, 528)]) + '''
<path class="f" d="M512 300 L720 500 L512 700 L304 500 Z" stroke-width="5"/>
<path class="f" d="M512 330 L690 500 L512 670 L334 500 Z" stroke-width="2"/>
<path d="M170 900 C170 520 330 230 512 230 C694 230 854 520 854 900" fill="none" stroke="#f7f1e4" stroke-width="40"/>
<path d="M170 900 C170 520 330 230 512 230 C694 230 854 520 854 900" fill="none" stroke="url(#g2)" stroke-width="32"/>
<path d="M170 900 C170 520 330 230 512 230 C694 230 854 520 854 900" fill="none" stroke="#2a2620" stroke-width="6" opacity="0.6"/>
<path class="o a" d="M500 1000 C505 900 508 820 512 740 L522 740 C520 820 518 900 516 1000 Z"/>
<path class="o b" d="M512 900 C460 880 420 860 390 820 C430 830 470 850 512 870 Z M516 850 C570 830 610 800 640 760 C600 775 560 800 516 820 Z M512 800 C470 780 440 760 420 730 C460 745 490 760 512 772 Z"/>
<path class="o c" d="M505 760 C495 730 500 700 517 690 C534 700 538 730 528 760 Z"/>
<path class="t" d="M508 700 L524 700 M506 715 L526 715 M506 730 L528 730 M507 745 L527 745"/>
''')
