# Тестовые персонажи и фоны (оригинальная векторная графика)
def person(name, o):
    skin, shade, hair, hair2, top, top2, eye = o['skin'], o['shade'], o['hair'], o['hair2'], o['top'], o['top2'], o['eye']
    female = o['female']
    back = f'<path d="M200 38C112 38 82 108 86 196C90 284 66 330 80 372C122 392 158 372 166 340L234 340C242 372 278 392 320 372C334 330 310 284 314 196C318 108 288 38 200 38Z" fill="{hair2}"/>' if female else ''
    body = (f'<path d="M168 262h64v52c0 24-64 24-64 0Z" fill="{shade}"/>'
            f'<path d="M40 720C46 540 62 400 100 350C122 322 156 314 168 302C176 334 224 334 232 302C244 314 278 322 300 350C338 400 354 540 360 720Z" fill="{top}"/>')
    if female:
        detail = (f'<path d="M168 302C176 336 224 336 232 302L244 310C232 366 168 366 156 310Z" fill="{top2}"/>'
                  f'<path d="M108 452C122 540 118 640 104 720M292 452C278 540 282 640 296 720" stroke="{top2}" stroke-width="6" fill="none" stroke-linecap="round"/>')
    else:
        detail = (f'<path d="M168 302L200 372L232 302C222 326 178 326 168 302Z" fill="#f4f1ea"/>'
                  f'<path d="M168 302L200 372L176 396L142 316ZM232 302L200 372L224 396L258 316Z" fill="{top2}"/>'
                  f'<path d="M200 372V720" stroke="{top2}" stroke-width="5"/><circle cx="214" cy="440" r="6" fill="{top2}"/><circle cx="214" cy="510" r="6" fill="{top2}"/>'
                  f'<path d="M106 450C118 540 116 640 106 720M294 450C282 540 284 640 294 720" stroke="{top2}" stroke-width="6" fill="none" stroke-linecap="round"/>')
    face = (f'<ellipse cx="112" cy="188" rx="14" ry="22" fill="{skin}"/><ellipse cx="288" cy="188" rx="14" ry="22" fill="{skin}"/>'
            f'<path d="M114 156C114 88 150 70 200 70C250 70 286 88 286 156C286 232 244 286 200 286C156 286 114 232 114 156Z" fill="{skin}"/>')
    eyes = ''
    for x in (162, 238):
        eyes += (f'<ellipse cx="{x}" cy="184" rx="17" ry="{15 if female else 11}" fill="#fff"/>'
                 f'<circle cx="{x}" cy="185" r="{11 if female else 9}" fill="{eye}"/><circle cx="{x}" cy="186" r="5" fill="#1d1620"/><circle cx="{x+4}" cy="180" r="3.5" fill="#fff"/>'
                 f'<path d="M{x-19} {174 if female else 175}Q{x} {159 if female else 168} {x+19} {174 if female else 175}" stroke="#3a2a2a" stroke-width="{5 if female else 4}" fill="none" stroke-linecap="round"/>'
                 f'<path d="M{x-18} {151 if female else 158}Q{x} {143 if female else 152} {x+18} {151 if female else 158}" stroke="{hair2}" stroke-width="{5 if female else 8}" fill="none" stroke-linecap="round"/>')
    mouth = (f'<path d="M180 245Q200 262 220 245Q200 251 180 245Z" fill="#c2545f" stroke="#c2545f" stroke-width="3" stroke-linejoin="round"/>' if female
             else '<path d="M181 248Q201 259 221 245" stroke="#8a4a45" stroke-width="4" fill="none" stroke-linecap="round"/>')
    nose = f'<path d="M202 202Q208 220 196 224" stroke="{shade}" stroke-width="4" fill="none" stroke-linecap="round"/>'
    blush = '<ellipse cx="143" cy="222" rx="18" ry="9" fill="#ee8c8c" opacity=".35"/><ellipse cx="257" cy="222" rx="18" ry="9" fill="#ee8c8c" opacity=".35"/>' if female else ''
    if female:
        front = (f'<path d="M108 190C96 96 140 50 200 50C262 50 304 94 292 190C284 150 272 128 256 108C230 146 176 160 132 154C122 164 114 176 108 190Z" fill="{hair}"/>'
                 f'<path d="M110 170C102 230 108 270 96 316C124 292 130 246 126 176ZM290 170C298 230 292 270 304 316C276 292 270 246 274 176Z" fill="{hair}"/>')
    else:
        front = f'<path d="M112 178C92 108 126 52 188 52C196 34 238 36 248 56C292 62 310 112 288 178C282 146 276 130 262 118C230 130 190 124 166 106C158 130 134 140 124 144C118 152 114 164 112 178Z" fill="{hair}"/>'
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 720" width="400" height="720">{back}{body}{detail}{face}{blush}{eyes}{nose}{mouth}{front}</svg>'
    open(name + '.svg', 'w').write(svg)

person('anna', dict(female=True, skin='#f6cfb4', shade='#e0ac91', hair='#a4492f', hair2='#7e3524', top='#2f8f8a', top2='#216d6a', eye='#3f7d4e'))
person('max', dict(female=False, skin='#eec2a0', shade='#d49f7e', hair='#33272a', hair2='#241b1e', top='#4a5a8f', top2='#354270', eye='#5d4130'))

def bg(name, body, defs=''):
    open(name + '.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" preserveAspectRatio="xMidYMid slice"><defs>{defs}</defs>{body}</svg>')
def grad(i, a, b): return f'<linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'

trees = ''.join(f'<rect x="{x-12}" y="{y}" width="24" height="120" fill="#7a5337"/><circle cx="{x}" cy="{y-20}" r="{r}" fill="{c}"/>' for x,y,r,c in [(110,390,110,'#4d8c4a'),(330,430,80,'#62a356'),(1010,420,90,'#62a356'),(1190,380,125,'#4d8c4a')])
bg('park', f'<rect width="1280" height="720" fill="url(#s)"/><circle cx="980" cy="120" r="60" fill="#fff3b0"/><path d="M0 470Q320 380 640 460T1280 450V720H0Z" fill="#8cc474"/>{trees}<path d="M0 560Q640 500 1280 560V720H0Z" fill="#6fae5c"/><path d="M560 530L720 530L940 720L340 720Z" fill="#dcc9a3"/>', grad('s','#86c5f0','#e3f4ff'))
win = '<rect x="470" y="90" width="340" height="280" rx="8" fill="url(#s)" stroke="#f5efe4" stroke-width="18"/><path d="M640 90V370M470 230H810" stroke="#f5efe4" stroke-width="10"/>'
books = ''.join(f'<rect x="{970+i*26}" y="{y-h}" width="22" height="{h}" fill="{c}"/>' for y in (260,370) for i,(h,c) in enumerate([(70,'#b5524a'),(82,'#42708c'),(64,'#d1a149'),(78,'#5b8a62'),(70,'#7d5a8c'),(85,'#b5524a'),(66,'#42708c')]))
bg('room', f'<rect width="1280" height="720" fill="#e9d3b8"/>{win}<rect x="950" y="150" width="230" height="340" fill="#8a5d3f"/><rect x="962" y="162" width="206" height="316" fill="#6d4730"/>{books}<path d="M962 260H1168M962 370H1168" stroke="#8a5d3f" stroke-width="12"/><rect y="500" width="1280" height="220" fill="#a9754f"/><path d="M0 500H1280" stroke="#80543a" stroke-width="10"/><rect x="90" y="360" width="290" height="180" rx="30" fill="#c56b5c"/><rect x="70" y="450" width="330" height="110" rx="24" fill="#a95548"/>', grad('s','#9fd0f2','#fbe7c6'))
import random
random.seed(7)
stars = ''.join(f'<circle cx="{random.randint(0,1280)}" cy="{random.randint(0,260)}" r="{random.choice([1.5,2,3])}" fill="#fff" opacity=".8"/>' for _ in range(70))
houses = ''
x = 0
while x < 1280:
    w = random.randint(110,200); h = random.randint(220,400)
    houses += f'<rect x="{x}" y="{560-h}" width="{w-8}" height="{h}" fill="{random.choice(["#2b2a4a","#34305a","#25243f"])}"/>'
    for wx in range(x+16, x+w-40, 38):
        for wy in range(560-h+22, 520, 52):
            if random.random() < .45: houses += f'<rect x="{wx}" y="{wy}" width="18" height="24" fill="#ffd27a"/>'
    x += w
bg('night', f'<rect width="1280" height="720" fill="url(#s)"/>{stars}<circle cx="1040" cy="110" r="46" fill="#f4efd8"/>{houses}<rect y="560" width="1280" height="160" fill="#1a1a2c"/><path d="M0 650H1280" stroke="#55557a" stroke-width="6" stroke-dasharray="60 50"/>', grad('s','#151a3c','#5a4a7c'))
