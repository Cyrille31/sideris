# Style commun des figures : dessin au crayon clair sur fond noir, ombré, à la manière des
# illustrations de Stellarium (rendu ensuite en lumière additive dorée dans le ciel).
DEFS = """
<defs>
  <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="w"/>
    <feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.2 1.15" result="ga"/>
    <feComposite in="d" in2="ga" operator="in" result="grain"/>
    <feBlend in="grain" in2="d" mode="multiply"/>
  </filter>
  <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
  <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9e1d1"/><stop offset="1" stop-color="#7a7264"/></linearGradient>
  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfc6b4"/><stop offset="1" stop-color="#5a5348"/></linearGradient>
  <linearGradient id="g3" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4eee2"/><stop offset="1" stop-color="#a39a8a"/></linearGradient>
  <linearGradient id="gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f8778"/><stop offset="1" stop-color="#3a352e"/></linearGradient>
  <radialGradient id="gr" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#f2ebdd"/><stop offset="1" stop-color="#6b6356"/></radialGradient>
  <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="7" stroke="#000" stroke-width="2.2" opacity="0.45"/></pattern>
  <pattern id="hatch2" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)"><line x1="0" y1="0" x2="0" y2="9" stroke="#fff" stroke-width="1.2" opacity="0.35"/></pattern>
</defs>
<style>
  .o { stroke:#f7f1e4; stroke-width:3.2; stroke-linejoin:round; stroke-linecap:round; }
  .t { stroke:#efe7d6; stroke-width:1.7; fill:none; stroke-linecap:round; stroke-linejoin:round; opacity:0.85; }
  .f { fill:none; stroke:#f7f1e4; stroke-width:3.2; stroke-linecap:round; stroke-linejoin:round; }
  .sh { fill:url(#hatch); }
  .a { fill:url(#g1); } .b { fill:url(#g2); } .c { fill:url(#g3); } .d { fill:url(#gd); } .r { fill:url(#gr); }
</style>
"""

def svg(body, W=1024):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}">{DEFS}<rect width="{W}" height="{W}" fill="#000"/><g filter="url(#pencil)">{body}</g></svg>'
