# Figures du ciel nordique
F = {}

def wheel(x, y, r):
    sp = ' '.join(f'M{x} {y} L{x + r*0.85*c:.0f} {y + r*0.85*s:.0f}' for c, s in [(1,0),(0.5,0.87),(-0.5,0.87),(-1,0),(-0.5,-0.87),(0.5,-0.87)])
    return f'<circle class="o r" cx="{x}" cy="{y}" r="{r}"/><circle class="t" cx="{x}" cy="{y}" r="{r*0.82:.0f}"/><path class="t" d="{sp}"/><circle class="o d" cx="{x}" cy="{y}" r="{r*0.2:.0f}"/>'

def goat(x, y, k=1.0, flip=False):
    t = f'translate({x} {y}) scale({-k if flip else k} {k})'
    return f'''<g transform="{t}">
<path class="o a" d="M-70 -10 C-60 -40 20 -45 50 -25 C70 -15 70 10 55 20 L-60 22 C-75 15 -78 0 -70 -10 Z"/>
<path class="sh" d="M-60 22 L55 20 C62 12 64 4 60 -2 C20 8 -30 10 -70 4 Z"/>
<path class="o a" d="M-55 18 L-62 70 L-50 70 L-42 20 Z M-25 20 L-22 72 L-11 72 L-12 20 Z M25 18 L30 70 L41 70 L37 18 Z M45 15 L58 68 L69 66 L55 12 Z"/>
<path class="o c" d="M50 -25 C60 -50 75 -60 95 -58 C110 -55 112 -40 100 -30 C92 -22 75 -15 62 -12 Z"/>
<path class="o d" d="M75 -58 C70 -90 50 -105 30 -108 C48 -95 58 -80 62 -60 Z M85 -60 C85 -92 72 -112 55 -122 C70 -100 74 -82 74 -62 Z"/>
<path class="o c" d="M96 -34 C100 -20 98 -8 92 2 C86 -8 86 -22 90 -32 Z"/>
<circle cx="88" cy="-46" r="4" fill="#222"/>
<path class="t" d="M-60 -20 q10 8 0 16 M-40 -28 q10 8 0 16 M-20 -32 q10 8 0 16 M0 -32 q10 8 0 16 M20 -30 q10 8 0 16"/>
</g>'''

# Karlvagn : le char de Thor tiré par ses deux boucs (Grande Ourse)
F['norse:005'] = f'''
<path class="o b" d="M560 470 L790 300 L860 440 L690 585 Z"/>
<path class="sh" d="M690 585 L860 440 L845 410 L680 545 Z"/>
<path class="t" d="M590 480 L800 330 M615 505 L815 362 M640 530 L830 395 M665 555 L845 425"/>
<path class="o c" d="M548 462 L790 288 L800 305 L560 480 Z"/>
<path class="t" d="M600 470 l12 -10 l12 4 l12 -12 M650 432 l12 -10 l12 4 l12 -12 M700 396 l12 -10 l12 4 l12 -12 M750 360 l12 -10 l12 4"/>
{wheel(640, 610, 62)}{wheel(820, 520, 55)}
<path class="o a" d="M580 520 C470 540 360 560 260 610 L250 595 C350 545 460 520 575 500 Z"/>
<path class="o d" d="M240 560 L270 650 L255 655 L225 565 Z"/>
{goat(170, 560, 1.15, True)}{goat(215, 720, 1.15, True)}
<g transform="translate(-40 110)"><path class="o a" d="M700 300 C690 250 700 200 730 180 L760 186 C770 220 765 260 750 300 Z"/>
<circle class="o r" cx="742" cy="150" r="30"/>
<path class="o c" d="M716 160 C720 200 745 215 770 205 C760 190 758 175 766 160 Z"/>
<path class="o d" d="M712 140 C715 112 768 108 774 140 C760 130 725 130 712 140 Z"/>
<path class="f" d="M716 128 C700 112 694 100 700 88 M770 128 C786 112 792 100 786 88"/>
<path class="o a" d="M745 230 C700 220 670 210 650 190 L660 176 C680 192 710 202 750 210 Z"/>
<path class="o d" d="M610 150 L660 150 L660 205 L610 205 Z"/><path class="o c" d="M630 205 L640 205 L640 250 L630 250 Z"/>
</g>
'''

# Kvennavagn : le chariot de la Femme (Freyja), tiré par ses deux chats vers la Polaire
F['norse:004'] = f'''
<path class="o b" d="M420 650 L500 615 L640 735 L560 850 L440 720 Z"/>
<path class="sh" d="M560 850 L640 735 L620 720 L548 820 Z"/>
<path class="t" d="M440 680 L600 790 M450 710 L585 815 M500 630 L620 735"/>
<path class="o c" d="M405 640 C410 620 430 615 440 630 C430 640 420 645 405 640 Z M630 725 C650 715 668 728 660 745 C648 742 638 736 630 725 Z"/>
<path class="t" d="M470 660 c10 -10 25 0 15 12 c-10 10 -22 -5 -12 -15 M540 720 c10 -10 25 0 15 12 c-10 10 -22 -5 -12 -15"/>
{wheel(470, 790, 50)}{wheel(640, 850, 46)}
<path class="o a" d="M495 620 C485 520 470 420 462 330 L475 328 C486 420 500 520 512 615 Z"/>
<path class="o d" d="M430 330 L510 315 L512 330 L432 345 Z"/>
<g transform="translate(445 270) scale(0.8)">
<path class="o a" d="M-55 10 C-50 -20 30 -25 55 -5 C65 10 55 25 40 28 L-45 30 C-60 28 -62 18 -55 10 Z"/>
<path class="o c" d="M40 -5 C45 -35 75 -40 85 -20 C92 -5 80 12 60 12 Z"/>
<path class="o c" d="M58 -30 L62 -52 L72 -34 Z M76 -32 L86 -50 L88 -28 Z"/>
<path class="f" d="M-55 10 C-80 0 -90 -30 -75 -50"/>
<path class="o a" d="M-40 28 L-44 62 L-34 62 L-30 28 Z M30 28 L34 62 L44 62 L40 26 Z"/>
<path class="t" d="M-30 -5 l0 25 M-10 -8 l0 28 M10 -8 l0 28"/>
</g>
<g transform="translate(560 240) scale(-0.75 0.75)">
<path class="o a" d="M-55 10 C-50 -20 30 -25 55 -5 C65 10 55 25 40 28 L-45 30 C-60 28 -62 18 -55 10 Z"/>
<path class="o c" d="M40 -5 C45 -35 75 -40 85 -20 C92 -5 80 12 60 12 Z"/>
<path class="o c" d="M58 -30 L62 -52 L72 -34 Z M76 -32 L86 -50 L88 -28 Z"/>
<path class="f" d="M-55 10 C-80 0 -90 -30 -75 -50"/>
<path class="o a" d="M-40 28 L-44 62 L-34 62 L-30 28 Z M30 28 L34 62 L44 62 L40 26 Z"/>
<path class="t" d="M-30 -5 l0 25 M-10 -8 l0 28 M10 -8 l0 28"/>
</g>
<path class="f" d="M470 330 C480 300 500 270 520 255 M470 330 C455 305 450 290 452 275"/>
<path class="o c" d="M505 165 L515 184 L536 186 L520 199 L526 220 L505 208 L486 221 L491 199 L475 186 L496 184 Z" opacity="0.8"/>
'''

# Orteil d'Aurvandil : l'orteil gelé lancé par Thor, dans une couronne de givre (Couronne boréale)
def crystal(x, y, r):
    return f'<path class="f" d="M{x-r} {y} L{x+r} {y} M{x-r*0.5:.0f} {y-r*0.87:.0f} L{x+r*0.5:.0f} {y+r*0.87:.0f} M{x-r*0.5:.0f} {y+r*0.87:.0f} L{x+r*0.5:.0f} {y-r*0.87:.0f}" stroke-width="2"/>'
arc = [(736, 295), (840, 491), (712, 705), (554, 744), (418, 764), (262, 690), (195, 426)]
F['norse:001'] = ''.join(crystal(x, y, 26) for x, y in arc) + ''.join(crystal((x1 + x2) / 2, (y1 + y2) / 2, 14) for (x1, y1), (x2, y2) in zip(arc, arc[1:])) + '''
<path class="o c" d="M400 640 C370 600 380 540 420 500 C470 450 540 420 590 440 C630 460 630 520 600 560 C560 610 500 650 450 660 C425 664 410 656 400 640 Z"/>
<path class="sh" d="M400 640 C410 656 425 664 450 660 C500 650 560 610 600 560 C615 540 622 520 620 500 C580 560 500 620 410 630 Z"/>
<path class="o a" d="M530 440 C560 425 600 432 612 458 C618 480 600 500 575 498 C548 495 530 470 530 440 Z"/>
<path class="t" d="M470 500 C460 520 462 540 470 560 M500 480 C490 505 492 528 502 548 M440 610 C470 600 500 585 525 565"/>
<path class="o c" d="M380 650 L372 700 L392 655 Z M430 668 L428 720 L444 668 Z M480 660 L486 712 L494 656 Z M540 630 L556 680 L558 622 Z"/>
<path class="f" d="M640 410 C680 380 700 350 710 320 M330 470 C300 440 260 430 230 440" stroke-width="2"/>
'''

# Úlfs kjaftr : la gueule du loup Fenrir (Hyades), enchaîné par Gleipnir
F['norse:002'] = '''
<path class="o b" d="M760 560 C800 500 860 480 910 500 C960 530 980 600 960 680 C945 750 900 820 830 850 C790 862 760 850 740 820 Z"/>
<path class="sh" d="M960 680 C945 750 900 820 830 850 C800 858 780 852 765 840 C850 800 910 730 930 640 Z"/>
<path class="o a" d="M790 700 C740 600 640 470 520 290 C500 255 470 210 454 184 C440 196 438 214 446 232 C520 380 620 540 720 700 Z"/>
<path class="o a" d="M760 620 C700 520 600 400 470 215 L520 300 C600 430 680 560 730 660 Z"/>
<path class="o d" d="M430 175 C440 160 468 160 476 178 C478 194 462 204 448 200 C436 196 428 188 430 175 Z"/>
<path class="o a" d="M780 740 C640 700 420 650 200 600 C188 596 182 588 188 580 C400 610 620 660 790 700 Z"/>
<path class="o a" d="M790 760 C700 760 500 720 230 640 L200 610 C420 670 620 715 785 725 Z"/>
<path class="t" d="M500 260 l16 4 l-6 16 l18 0 l-8 16 l20 -2 l-8 18 l20 -2 l-8 18 l22 -2 M250 600 l4 18 l12 -14 l4 20 l14 -14 l4 20 l14 -14 l4 22 l16 -14"/>
<path class="o c" d="M855 560 C870 548 892 552 892 572 C885 586 862 586 855 572 Z"/><circle cx="874" cy="568" r="5" fill="#111"/>
<path class="o c" d="M860 500 C870 440 900 400 930 385 C940 430 935 470 915 505 Z M905 515 C940 470 975 450 1005 450 C995 490 975 525 945 545 Z"/>
<path class="t" d="M560 380 C600 420 650 470 700 520 M800 640 C830 660 850 690 860 720 M900 600 C920 640 925 690 915 740 M850 780 l20 10 M870 760 l22 8 M890 735 l22 6 M820 800 l18 12"/>
<path class="f" d="M700 840 C760 880 830 895 900 880 C940 870 980 850 1010 820" stroke-width="5" stroke-dasharray="14 8"/>
'''

# Fiskikarlar : trois pêcheurs dans leur barque (baudrier d'Orion)
def man(x, y):
    return f'''<path class="o a" d="M{x-26} {y+80} C{x-30} {y+40} {x-24} {y+20} {x} {y+18} C{x+24} {y+20} {x+30} {y+40} {x+26} {y+80} Z"/>
<circle class="o r" cx="{x}" cy="{y}" r="22"/>
<path class="o c" d="M{x-22} {y+4} C{x-18} {y+30} {x+18} {y+30} {x+22} {y+4} C{x+10} {y+14} {x-10} {y+14} {x-22} {y+4} Z"/>
<path class="o d" d="M{x-24} {y-4} C{x-20} {y-34} {x+20} {y-34} {x+24} {y-4} C{x+10} {y-12} {x-10} {y-12} {x-24} {y-4} Z"/>'''
F['norse:003'] = f'''
<g transform="rotate(-37 512 512)">
<path class="o b" d="M120 560 C200 640 820 640 900 560 C920 600 880 660 820 680 L200 680 C140 660 100 600 120 560 Z"/>
<path class="sh" d="M200 680 L820 680 C860 668 890 640 905 610 C700 650 320 650 130 610 C150 650 170 670 200 680 Z"/>
<path class="t" d="M140 590 C300 640 720 640 885 590 M160 620 C320 665 700 665 870 620"/>
<path class="o c" d="M120 560 C90 520 80 470 100 430 C120 450 125 500 135 545 Z M900 560 C930 520 940 470 920 430 C900 450 895 500 885 545 Z"/>
<path class="o d" d="M90 430 c-15 -20 0 -40 20 -30 c10 10 0 25 -10 30 Z M930 430 c15 -20 0 -40 -20 -30 c-10 10 0 25 10 30 Z"/>
<path class="f" d="M300 560 L240 440 M700 560 L780 430" stroke-width="3"/>
<path class="f" d="M780 430 C800 520 820 640 840 760" stroke-width="1.5"/>
<path class="f" d="M100 720 C180 700 260 740 340 720 C420 700 500 740 580 720 C660 700 740 740 820 720 C880 705 920 720 960 730" stroke-width="2"/>
</g>
{man(197, 744 - 60)}{man(521, 532 - 60)}{man(822, 273 - 60)}
'''

# Ásar bardagi : le champ de bataille des Ases (Cocher) — boucliers, épée, hache et casque
def shield(x, y, r):
    return f'''<circle class="o r" cx="{x}" cy="{y}" r="{r}"/><circle class="o d" cx="{x}" cy="{y}" r="{r*0.22:.0f}"/>
<path class="t" d="M{x-r} {y} L{x+r} {y} M{x} {y-r} L{x} {y+r} M{x-r*0.7:.0f} {y-r*0.7:.0f} L{x+r*0.7:.0f} {y+r*0.7:.0f} M{x-r*0.7:.0f} {y+r*0.7:.0f} L{x+r*0.7:.0f} {y-r*0.7:.0f}"/>
<circle class="t" cx="{x}" cy="{y}" r="{r*0.9:.0f}"/>'''
F['norse:006'] = shield(330, 380, 120) + shield(690, 520, 135) + '''
<path class="o c" d="M300 840 L320 820 L720 230 L745 200 L740 240 L340 845 Z"/>
<path class="o d" d="M290 790 L360 860 L345 875 L275 805 Z"/><path class="o b" d="M318 845 L290 880 L305 892 L335 858 Z"/>
<path class="o c" d="M800 840 L780 820 L360 260 L372 250 L792 812 Z"/>
<path class="o b" d="M330 230 C300 200 300 160 340 150 C360 190 380 220 400 250 L370 270 Z"/>
<path class="o a" d="M450 420 C450 340 580 330 590 420 L590 470 L450 470 Z"/>
<path class="sh" d="M545 350 C580 370 590 400 590 420 L590 470 L560 470 C565 430 560 380 545 350 Z"/>
<path class="o d" d="M440 470 L600 470 L600 490 L440 490 Z"/>
<path class="o c" d="M512 470 L500 540 L524 540 Z"/>
<path class="t" d="M460 420 L580 420 M470 380 C500 370 540 370 570 380"/>
'''
