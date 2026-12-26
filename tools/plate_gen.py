"""Draw the original organ-to-cell schematic as compact SVG paths.

The method uses cubic anatomy contours, engraved hatching, branching airway
curves and rounded Voronoi patches. This illustration has no analytical role.
Run with Python 3.9 or later. No packages or input measurements are required.
"""
from pathlib import Path
from random import Random
from math import pi, cos, sin, atan2, hypot
import re

rng = Random(271034)
u = rng.uniform
out = []
put = out.append
ink = '#49362b'
sepia = '#775339'
fine = '#957456'
buff = '#dbc3a6'
paper = '#fffbf3'

def n(value):
    return ('%.1f' % value).removesuffix('.0').replace('-0.0','0')

def p(c):
    return n(c.real)+','+n(c.imag)

def v(a, r=1):
    return complex(cos(a),sin(a))*r

def path(d, fill='none', stroke='none', width=1, alpha=1):
    attrs = f' fill="{fill}"'
    if stroke!='none':
        attrs += f' stroke="{stroke}" stroke-width="{width}"'
    if alpha != 1:
        attrs += f' opacity="{alpha}"'
    put(f'<path d="{d}"{attrs}/>')

def dot(c, r, fill, stroke='none', width=.65, alpha=1):
    put(f'<circle cx="{n(c.real)}" cy="{n(c.imag)}" r="{n(r)}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" opacity="{alpha}"/>')

def raw(points, close=False):
    return 'M'+' '.join(map(p, points))+('Z' if close else '')

def smooth(pts):
    d = 'M'+p((pts[-1]+pts[0])/2)
    return d+''.join(f'Q{p(z)} {p((z+x)/2)}' for z,x in zip(pts,pts[1:]+pts[:1]))+'Z'

def bz(a,b,c,d,t):
    return a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3

def sample(d):
    # Evaluate contours in absolute M, C, Q and L commands.
    ops = re.findall('[MCQLZ]|-?[0-9.]+',d)
    pts = []
    def pair():
        return complex(float(ops.pop(0)),float(ops.pop(0)))
    while ops:
        if ops[0].isalpha():
            typ = ops.pop(0)
        if typ=='M':
            pts.append(pair())
            typ='L'
            continue
        a=pts[-1]
        if typ == 'C':
            b,c,z=pair(),pair(),pair()
        elif typ == 'Q':
            b,z=pair(),pair()
            c=z+(b-z)*2/3
            b=a+(b-a)*2/3
        elif typ in ('L','Z'):
            z=pair() if typ=='L' else pts[0]
            b=(z+2*a)/3
            c=(2*z+a)/3
        else:
            raise ValueError(typ)
        m=max(4,int(abs(a-b)+abs(c-b)+abs(z-c)))
        pts.extend(bz(a,b,c,z,i/m) for i in range(1,m+1))
    return pts

def tangent(pts,i):
    a=pts[min(i+2,len(pts)-1)]-pts[max(i-2,0)]
    return a/max(.0001,abs(a))

def ribbon(pts,w):
    r=[1j*tangent(pts,i)*w(i/(len(pts)-1)) for i in range(len(pts))]
    return raw([a+b for a,b in zip(pts,r)]+[a-b for a,b in zip(pts[::-1],r[::-1])],True)

def engraving(pts,size,step=2.5, color=sepia,alpha=.63,sw=.42,side=1,lean=.28,edge=False):
    a=[];dist=0
    for i in range(1,len(pts)-1):
        dist+=abs(pts[i]-pts[i-1])
        if dist<step: continue
        dist=0
        t=i/(len(pts)-1)
        h=size*(.52+.28*cos(13*t)+.25*sin(22*t) if edge else sin(t*pi)**.65)*u(.68,1.15)
        if h<.9: continue
        axis=tangent(pts,i)
        z=pts[i]+axis*1j*side*u(.1,.7)
        b=z+axis*(side*1j+.25*lean)*h*.50
        c=z+axis*(side*1j+lean)*h
        a.append(f'M{p(z)}Q{p(b)} {p(c)}')
    if a:path(''.join(a),'none',color,sw,alpha)

def begin(name, d):
    put(f'<defs><clipPath id="nw-{name}"><path d="{d}"/></clipPath></defs><g clip-path="url(#nw-{name})">')

def end():
    put('</g>')

def gradient(name,colors,pos=None):
    if pos is None:
        tag='linearGradient'
        extra='x1="0" y1="0" x2=".18" y2="1"'
    else:
        tag='radialGradient'
        extra=f'cx="{pos[0]}" cy="{pos[1]}" r="{pos[2]}"'
    put(f'<{tag} id="nw-{name}" {extra}>'+''.join(f'<stop offset="{i/(len(colors)-1):.3f}" stop-color="{color}"/>' for i,color in enumerate(colors))+f'</{tag}>')
    return f'url(#nw-{name})'

put('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 440" width="680" height="440" stroke-linejoin="round" stroke-linecap="round">')
put('<defs>')
ivory=gradient('cortex',['#fffdf8','#f9f1e7','#f1e4d2','#ceb191'],(.38,.30,.75))
lung=gradient('lung',['#fcf3e7','#f8e9d9','#e8d2ba','#c69979'],(.37,.42,.74))
soft=gradient('soft',['#fdf9f2','#eddfcd','#c5a384'])
field=gradient('stroma',['#fbf1dc','#f6ead7','#e2caac'],(.42,.37,.81))
put('</defs>')

def sulcus(d, major=1, side=1):
    pts=sample(d)
    path(d,'none','#bd9a73',4.1*major,.22)
    if major>.65:
        engraving(pts,8*major,1.85,sepia,.7,.37,side)
    offsets=pts[::3]+[pts[-1]]
    if len(offsets)<4:return
    path(raw([z-2.25j*tangent(offsets,i)*major*side for i,z in enumerate(offsets)]),'none','#fffdf7',1.34*major,.90)
    path(ribbon(offsets,lambda t: (.07+sin(pi*t)**.48)*major*.91),ink)
    if major>=1.05:
        path(raw([z+3j*tangent(offsets,i)*major*side for i,z in enumerate(offsets)][3:-3]),'none',sepia,.44,.7)

def brain():
    put('<g transform="translate(2 3) scale(1.02)">')
    stem='M143 159C154 169 157 174 153 184C151 193 156 197 163 201C171 206 169 223 168 234Q178 238 188 235C186 221 185 213 190 206C199 195 213 188 213 173Z'
    path(stem,soft,ink,1.35)
    begin('stem',stem)
    for k in range(12):
        x=168+k*1.7
        path(f'M{n(x-8)} 189Q{n(x+2)} 203 {n(x)} 239','none',sepia if k%3 else paper,.54,.88)
    for y in range(180,201,2):
        path(f'M151 {y}Q164 {y+4} 176 {y-2}','none',ink,.5)
    end()
    hind='M175 173C191 166 231 138 253 159C262 167 262 188 252 199Q245 207 234 207C225 215 209 215 201 210Q191 210 186 202C179 200 173 183 175 173Z'
    path(hind,soft,ink,1.5)
    begin('hind',hind)
    for k in range(24):
        y=159+k*2.55
        path(f'M171 {n(y-8)}C184 {n(y-2)} 187 {n(y+4)} 199 {n(y+2)}C208 {n(y+7)} 220 {n(y+8)} 232 {n(y)}Q252 {n(y-1)} 264 {n(y-17)}','none',ink if k%5==0 else sepia,1.18 if not k%5 else .56,.96)
        if k%2==0:
            path(f'M195 {n(y+3)}Q214 {n(y+13)} 232 {n(y+1)}Q250 {n(y+1)} 262 {n(y-13)}','none',paper,.8)
    for x in (198,229):
        d=f'M{x} 164Q{x-2} 191 {x+6} 215'
        engraving(sample(d),5,2.3,side=-1)
    end()
    cortex=('M23 102C20 94 24 86 30 82Q31 69 45 63Q48 53 60 51C65 40 76 40 84 38'
            'Q92 30 105 31Q113 26 125 28Q140 23 153 28C162 24 178 29 186 34Q202 33 213 44'
            'Q225 44 234 57C244 57 253 66 257 77Q268 79 271 93Q281 101 282 113'
            'C291 121 289 133 288 138C294 150 280 159 276 160Q271 170 256 168'
            'Q242 173 229 169Q217 176 205 175Q190 182 176 186Q165 194 153 191'
            'C142 196 131 193 124 190Q111 190 107 182C99 180 97 168 102 160'
            'Q93 155 86 151Q80 158 70 159C60 166 47 159 43 154Q33 152 30 143'
            'Q21 141 21 128C14 121 16 108 23 102Z')
    path(cortex,ivory,ink,1.5)
    begin('hem',cortex)
    engraving(sample(cortex),13,1.8,ink,.8,.46,1,.46,True)
    # Principal fissures, central sulcus, precentral and temporal folds
    folds=[
        ('M86 151C103 151 97 138 111 132C123 127 140 134 149 121C154 114 168 117 178 110C183 107 181 96 194 90',1.68,1),
        ('M149 116C161 95 139 96 147 77C151 66 159 75 164 61C167 49 178 50 177 31',1.46,1),
        ('M133 115C133 103 124 88 135 74C142 62 126 57 144 50Q159 45 153 28',1.12,-1),
        ('M163 101C173 90 162 81 172 73C182 64 177 55 189 52Q198 49 193 36',1.15,-1),
        ('M103 158C113 138 142 150 155 133C164 123 181 134 193 117C206 101 223 121 236 108',1.25,1),
        ('M118 175C121 156 138 167 149 156C170 136 181 153 196 136C207 123 219 137 226 120',1.14,1),
        ('M135 181C157 187 158 162 179 165C193 167 202 149 217 147C231 145 231 129 246 135',1,1),
        ('M186 86C195 66 210 80 221 66C226 59 230 59 235 58',1.1,1),
        ('M202 92C217 100 226 77 240 81C252 84 251 97 262 94',1,1),
        ('M28 82C43 71 54 85 67 75C79 65 88 79 97 64C107 48 114 66 127 49',1.14,-1),
        ('M20 107Q34 92 48 101C61 109 70 99 77 93C91 81 99 97 110 85Q116 79 112 70',1.1,1),
        ('M31 144C32 127 42 117 56 121C68 124 79 121 85 111C93 99 116 114 119 94',1.13,1),
        ('M53 146C67 154 67 133 83 135C95 138 90 123 112 119Q122 117 122 111',1,1)]
    for args in folds:sulcus(*args)
    minor=[
        'M23 102C35 99 25 86 41 87Q51 86 55 94','M47 64Q59 61 61 71',
        'M23 129C30 116 43 110 50 116','M43 155Q39 131 57 132',
        'M69 159Q78 155 76 144','M91 149Q79 139 91 136','M99 133Q105 125 101 121',
        'M90 109C81 107 75 102 81 91','M44 118Q48 111 42 105',
        'M64 114Q68 114 70 101','M59 51Q63 57 74 54Q90 50 88 65',
        'M50 74Q53 66 48 60','M68 75Q61 82 69 89',
        'M83 38C82 51 100 39 102 51','M90 89Q95 81 106 81',
        'M107 30Q106 44 121 37Q133 35 127 50','M122 30Q130 32 138 27',
        'M105 104Q110 94 101 90','M122 83Q127 71 121 61',
        'M169 29Q158 50 161 57','M141 63Q149 65 154 56',
        'M181 59Q176 47 186 42','M174 108Q168 98 179 91',
        'M177 81Q170 75 174 70','M195 60C201 61 205 49 213 44',
        'M201 72Q194 69 196 61','M213 91Q211 83 202 83',
        'M246 63Q245 72 234 72','M257 77Q267 85 260 91',
        'M203 104Q210 98 220 103','M188 103Q193 109 201 106',
        'M235 108C247 101 233 96 247 91','M257 92Q253 105 267 106Q277 105 281 115',
        'M236 125C243 110 264 123 268 105','M288 138Q280 127 269 131C257 134 263 124 250 122',
        'M230 158C243 148 251 159 262 146Q271 135 281 144','M260 167Q257 155 271 153',
        'M252 138Q255 152 268 140','M242 168Q231 166 224 159',
        'M200 176Q204 162 222 158','M181 185Q175 172 191 167',
        'M120 189Q132 186 125 175','M110 181Q99 166 115 156',
        'M136 161Q129 170 139 173','M154 191Q152 183 166 177',
        'M177 165Q165 160 177 151','M190 140Q201 146 206 138',
        'M164 147Q160 138 171 138','M127 143Q137 145 132 154',
        'M119 127Q122 122 131 121','M214 132Q221 134 216 141']
    for k,d in enumerate(minor):
        sulcus(d,.82 if k%3==0 else .69,1 if k%2 else -1)
    end()
    path(cortex,'none',ink,1.3)
    end()

def lungs():
    put('<g transform="translate(-3 -2)">')
    left=('M456 46C475 31 488 48 494 64C504 88 498 112 502 127'
          'C508 144 499 148 502 170C510 201 501 216 479 219'
          'C451 219 430 250 394 246C379 245 379 229 383 212'
          'C386 194 386 163 395 143C401 118 419 78 456 46Z')
    right=('M554 69C559 44 574 35 591 46C627 72 646 116 654 159'
           'C658 174 660 197 665 218C669 244 660 255 636 245'
           'C610 234 594 224 576 225C558 225 548 216 557 203'
           'C568 189 571 180 566 169C559 153 547 150 550 123Q555 95 554 69Z')
    for side,casing in enumerate((left,right)):
        path(casing,lung,ink,1.42)
        begin('lob'+str(side),casing)
        # Hatching follows the pleura, then scallops trace lobular contours.
        pts=sample(casing)
        engraving(pts,19,1.38,sepia,.84,.47,1,.42,True)
        engraving(pts,11,2.1,sepia,.55,.38,1,-.48,True)
        for distance in [2.8,4.7,8.5]:
            path(raw([pts[i]+1j*tangent(pts,i)*distance for i in range(0,len(pts),8)]),'none',paper if distance==4.7 else fine,.65,.76)
        d=[]
        for k in range(245):
            a=complex(u(388,502) if not side else u(554,661),u(46,244))
            f=u(0,2*pi)
            r=u(1.0,3.9)
            d.append(f'M{p(a)}q{p(v(f,r))} {p(v(f+.97,r*1.5))}t{p(v(f+1.7,r*1.8))}')
        path(''.join(d),'none',sepia,.42,.30)
        sutures=['M389 169C414 153 439 170 469 144','M399 244C415 211 460 165 468 146C477 121 485 107 505 95'] if not side else ['M547 104C580 116 580 168 611 195Q645 231 652 252']
        for s in sutures:
            path(s,'none',paper,4,.94)
            path(s,'none',sepia,1.45,.95)
            engraving(sample(s),13,1.8,ink,.55,.45,1,.45,True)
        # Distal branches are clipped to their ipsilateral lung.
        roots=[
            [
                ('M482 127C476 113 481 95 476 84Q473 69 478 52',4.4),
                ('M476 86Q470 72 451 61',2.15),('M479 98C472 95 455 85 440 79',2.65),
                ('M480 117Q461 99 432 102',3.25),('M460 107Q453 95 442 92',1.8),
                ('M457 105Q444 117 418 118',2.35),
                ('M479 134C458 139 446 127 425 139Q413 144 405 141',3.5),
                ('M440 134Q432 149 413 153',2.1),
                ('M469 149Q452 151 443 167Q439 181 409 185',3.05),
                ('M450 158Q428 161 402 177',1.85),('M432 177Q423 191 400 198',1.36),
                ('M466 154C453 180 437 198 425 210Q411 223 396 231',4.1),
                ('M440 194Q418 202 401 211',2.05),
                ('M458 168C456 187 454 204 438 217',2.65),
                ('M472 145C462 171 480 181 463 206',3.15),
                ('M468 164Q492 176 484 201',1.75),
                ('M480 135Q492 153 495 166',2.15)
            ],
            [
                ('M570 129C584 100 564 92 581 51',4.1),
                ('M574 86Q564 81 564 67',1.9),('M577 91Q581 75 598 63',2.6),
                ('M577 111C583 94 598 83 611 81',3.1),('M588 94Q592 83 590 73',1.48),
                ('M591 93Q602 92 617 99',1.75),
                ('M572 130C596 106 601 122 630 117',3.6),
                ('M596 117Q603 102 611 105',1.8),('M607 117Q623 124 638 137',1.76),
                ('M582 142C596 138 610 128 626 142Q635 150 641 150',3.2),
                ('M615 136Q616 149 632 157',1.55),
                ('M570 129C580 152 576 173 584 182Q592 200 582 214',3.38),
                ('M580 173Q586 190 563 212',2.1),
                ('M593 153C602 175 626 161 647 180',3.57),
                ('M611 168Q625 182 640 182',1.81),
                ('M598 164C604 190 617 193 619 221',3.63),
                ('M606 187Q602 209 607 217',1.73),
                ('M608 189Q638 195 651 224',3.15),
                ('M633 202Q641 198 654 204',1.65),
                ('M632 202Q631 218 641 228',1.47)
            ]]
        ducts=[]
        def twig(pos,a,L,w,depth):
            bend=u(-.49,.49)
            to=pos+v(a+bend*.45,L)
            mid=pos+v(a-bend,L*.42)
            d=f'M{p(pos)}Q{p(mid)} {p(to)}'
            ducts.append((d,w))
            if depth>0:
                for sign in [-1,1]:
                    twig(to,a+bend+sign*u(.35,.79),L*u(.55,.72),w*.65,depth-1)
        for d,width in roots[side]:
            pts=sample(d)
            a=atan2(tangent(pts,-4).imag,tangent(pts,-4).real)
            for angle in (-.54,.46):
                twig(pts[-1],a+angle,u(6.2,10.0),.7,1)
            for i in range(9,len(pts)-5,11):
                angle=atan2(tangent(pts,i).imag,tangent(pts,i).real)+rng.choice([-1,1])*u(.9,1.3)
                twig(pts[i],angle,u(6.3,11.5),1,1)
        for d,w in ducts:
            path(d,'none',sepia,round(.46+w*.47,2),.85)
        for d,width in roots[side]:
            pts=sample(d)
            spline=pts[::4]+[pts[-1]]
            path(ribbon(spline, lambda t: width*(.85-.70*t)+.38),ink)
            path(ribbon(spline, lambda t: width*(.85-.80*t)-.12),paper)
            if width>2.7:
                h=[]
                for i in range(3,len(pts)-5,5):
                    t=i/(len(pts)-1)
                    delta=tangent(pts,i)*(.63-.61*t)*width
                    h.append(f'M{p(pts[i]+delta*1j)}Q{p(pts[i]+delta*.45)} {p(pts[i]-delta*1j)}')
                path(''.join(h),'none',sepia,.54,.88)
        end()
        path(casing,'none',ink,1.3)
    trachea=('M511 21Q522 16 535 21C533 45 537 76 535 94'
             'C535 100 565 114 576 127Q592 146 600 168L594 168'
             'Q583 142 570 138C549 127 531 122 523 114'
             'Q509 129 485 137Q475 145 467 161L462 158'
             'C465 144 470 133 478 124Q490 108 511 96C513 83 510 44 511 21Z')
    path(trachea,soft,ink,1.32)
    begin('airway',trachea)
    for i in range(4):
        path(f'M{512+i*2} 19Q{511+i*2} 56 {512+i*2} 96Q464 {119+i*8} 463 160','none',sepia if i<2 else paper,.68,.78)
        path(f'M{534-i*2} 19Q{536-i*2} 56 {534-i*2} 96Q583 {119+i*8} 600 157','none',sepia if i<2 else paper,.63,.63)
    for y in range(24,98,7):
        d=f'M509 {y}Q523 {y+6} 537 {y}'
        path(d,'none',ink,1.12)
        path(f'M509 {y+2}Q523 {y+8} 537 {y+2}','none',paper,1.45)
    for k in range(2):
        d=('M518 102C509 109 489 119 481 130Q469 144 464 162' if k==0 else 'M529 102C542 117 562 117 572 132Q590 147 597 168')
        pts=sample(d)
        for i in range(2,len(pts)-2,7):
            delta=tangent(pts,i)*(13-9*i/len(pts))
            z=pts[i]
            path(f'M{p(z+1j*delta)}Q{p(z+delta*.33)} {p(z-1j*delta)}','none',ink,.83)
            z+=1.4*tangent(pts,i)
            path(f'M{p(z+1j*delta)}Q{p(z+delta*.33)} {p(z-1j*delta)}','none',paper,1.10)
    end()
    path(trachea,'none',ink,1.2)
    path('M511 21Q521 28 535 21Q523 17 511 21',sepia,ink,.76)
    end()

def voronoi(seeds,index):
    # Bisect a bounded square in the local frame of one epithelial cell.
    z=seeds[index]
    corners=[complex(x,y) for x,y in [(-29,-29),(29,-29),(29,29),(-29,29)]]
    for j,other in enumerate(seeds):
        axis=other-z
        if j==index or abs(axis)>61:
            continue
        dots=[(p*axis.conjugate()).real-abs(axis)**2*.5 for p in corners]
        result=[]
        for i,a in enumerate(corners):
            j=(i+1)%len(corners)
            if dots[i]<=0:
                result.append(a)
            if (dots[i]<=0)!=(dots[j]<=0):
                result.append(a+(corners[j]-a)*dots[i]/(dots[i]-dots[j]))
        corners=result
    return [z+c*.954 for c in corners]

def ellipse(center,rx,ry,a,color,edge,sw,rough=.10,N=9):
    pts=[center+(v(k*2*pi/N).real*rx+1j*v(k*2*pi/N).imag*ry)*u(1-rough,1+rough)*v(a) for k in range(N)]
    path(smooth(pts),color,edge,sw)
    return pts

def lymph(z,r,color='#d6c6d9',edge='#59405c',nuc='#80618a'):
    pts=ellipse(z,r,r*1.01,u(0,pi),color,edge,1,.10,11)
    ellipse(z-.08*r+.08j*r,r*.67,r*.71,u(0,pi),nuc,edge,.72,.22)
    dot(z-.24*r-.13j*r,r*.18,paper,'none',alpha=.72)
    for k in range(4):
        dot(z+v(k*1.65,.39*r),r*.08,edge,'none',alpha=.89)
    path(f'M{p(pts[6])}Q{p(pts[7])} {p(pts[8])}','none',paper,.9,.94)

def epithelium():
    seeds=[]
    for i in range(-7,8):
        for j in range(-7,8):
            z=complex(i*26+(j%2)*13+u(-5,5), j*22+u(-5,5))
            if abs(z)<165:
                seeds.append(z)
    for i,z in enumerate(seeds):
        dist=z.imag-.66*z.real-8*sin(z.real*.05)
        if abs(z)>126 or (-44<dist<51):
            continue
        pts=voronoi(seeds,i)
        palette=('#dab093','#d8957e','#e9a68e','#e3b598','#ebc2a1','#d9967c')
        fill=rng.choice(palette)
        path(smooth(pts),fill,'#844d3f',.98)
        hi=[z+(pt-z)*.82 for pt in pts]
        for j in range(1,len(hi)+1):
            b=hi[j%len(hi)]
            a=hi[j-1]
            m=(a+b)/2
            if (m-z).imag+.5*(m-z).real<0:
                path(f'M{p((a+m)/2)}Q{p(m)} {p((b+m)/2)}','none',paper,.95,.72)
        center=z+v(u(0,2*pi),u(0,1.5))
        radius=u(5.4,7.2)
        ellipse(center,radius*1.16,radius*.94,u(0,pi),rng.choice(['#9c5e65','#ac6559','#996275']),'#5e393c',.93,.19)
        dot(center-1.3-1.3j,1.34,'#f2dcc1')
        dot(center+2+1j,.89,'#5e393c')
        for k in range(5):
            x=center+v(u(0,pi*2),radius*u(1.06,1.39))
            dot(x,.6,'#a15c46','none',alpha=.75)

def stellate(z,a,scale=1):
    put(f'<g transform="translate({z.real} {z.imag}) rotate({a}) scale({scale})">')
    edge='#244e4c'
    fill='#72aca2'
    for k in range(8):
        q=k*pi*.25+u(-.16,.16)
        tip=v(q,u(26.0,36.0))
        direction=v(q-.30,u(13,24))
        stem=tip*.7
        start=v(q,8)
        branch=tip+v(q+1.15,u(5,10))
        path(f'M{p(start-v(q,3)*1j)}Q{p(direction-1j*v(q,1.4))} {p(stem-1j*v(q,1.2))}Q{p(tip-v(q,4))} {p(tip+v(q-.41,5.4))}Q{p(tip)} {p(stem+v(q,3))}Q{p(tip+1j*v(q,4))} {p(branch)}Q{p(tip+1j*v(q,5))} {p(stem+1j*v(q,1.5))}Q{p(direction+1j*v(q,1.8))} {p(start+1j*v(q,3.5))}',fill,edge,.94)
        tip2=stem+v(q+1.21,9)
        path(f'M{p(stem)}Q{p(tip2)} {p(tip2+v(q+.51,5))}','none',edge,.83)
        dot(branch,1.09,edge)
    points=[v(i*pi/11,(u(16,20) if i%2==0 else u(10,16))) for i in range(22)]
    path(smooth(points),'#74b3a5',edge,.83)
    path('M-5 -9C-13 -7 -10 5 -5 8Q4 14 9 5C11 2 7 -2 5 0Q-1 3 0 -5C1 -8 -1 -10 -5 -9Z','#2e6766','#183d40',1.03)
    dot(-5-4.2j,1.7,'#b9d6bd')
    for j in range(14):
        x=v(pi*j/7, u(10,13))
        dot(x,u(.7,1.5),rng.choice(['#407570','#cbe9d6','#94d2c9']),edge,.23)
    end()

def spindle(z,a,s):
    put(f'<g transform="translate({z.real} {z.imag}) rotate({a}) scale({s})">')
    path('M-28 5C-8 1 -11 -5 0 -5C9 -5 8 1 27 -4C14 -1 9 4 0 5Q-8 6 -16 4Z','#deb76d','#886029',.91)
    ellipse(-.3j,7,2.75,-.13,'#906433','#654125',.74)
    path('M-7 -2Q-2 -6 5 -3','none',paper,.92)
    end()

def tissue():
    center=334+310j
    for z in (218+121j,468+132j):
        az=atan2((center-z).imag,(center-z).real)
        r=v(az)
        a=z+r*12
        b=center-r*118
        path(raw([a,b]),'none',paper,3.65,.95)
        path(raw([a,b]),'none',ink,1.25)
        for rr,c,k in [(13.2,paper,3),(13.2,ink,1),(10.6,ink,.78)]:
            dot(z,rr,'none',c,k)
        dot(z,3.7,'#a56144',paper,1.3)
    put(f'<g transform="translate({center.real} {center.imag})">')
    dot(0,120,paper,ink,1.34)
    dot(0,116.9,'none',sepia,.73)
    dot(0,113.8,field,ink,1.12)
    begin('lens','M-113 0A113 113 0 1 0 113 0A113 113 0 1 0 -113 0Z')
    for k in range(47):
        y=u(-72,72)
        z=complex(-135,y-80)
        b=complex(-61,y+u(-60,-8))
        c=complex(37,y+u(-29,60))
        t=complex(134,y+80)
        path(f'M{p(z)}C{p(b)} {p(c)} {p(t)}','none',rng.choice([paper, '#ae8a6d','#c3a183','#956a53']),round(u(.34,1.15),2),.62)
    d=[]
    for k in range(130):
        z=complex(u(-110,110),u(-110,110))
        d.append(f'M{p(z)}l{p(v(u(-.2,1),u(.5,1.3)))}')
    path(''.join(d),'none','#986f4d',.74,.70)
    epithelium()
    for z,a,s in [(-64-75j,27,.84),(6-33j,27,.84),(-10+37j,39,.88),(70+38j,27,1),(57+81j,34,1.1),(-91-26j,59,.86)]:
        spindle(z,a,s)
    stellate(-9+0j,-6,1.05)
    stellate(69+70j,13,.68)
    stellate(-91-60j,27,.62)
    for z,r in [(-48-33j,11),(-56-10j,8.9),(-72-21j,8.1),(39+20j,8.5),(42+41j,8.6),(13+47j,8.6),(27+61j,7.0),(-39+16j,10.8),(24-4j,12.0),(43-52j,6.6),(87+31j,8.3),(-70+57j,7)]:
        lymph(z,r)
    for z,r in [(-28-54j,10.6),(-42-11j,6.72),(23+25j,9.8),(56+10j,9.6),(39+76j,9.6),(-78-45j,8.0)]:
        lymph(z,r,'#f5d78d','#835724','#c78a3f')
    end()
    dot(0,113.2,'none',ink,1.07)
    for k in range(4):
        z=v(k*pi*.5,116.9)
        path(raw([z*.963,z*1.044]),'none',ink,1.37)
    end()

if __name__=='__main__':
    brain()
    lungs()
    tissue()
    put('</svg>')
    path_out=Path(__file__).resolve().parents[1]/'src'/'plate.svg'
    path_out.write_text(''.join(out)+'\n',encoding='utf8')
