# 사진 가져오기 시험 그림(가짜 창작 가사·코드) 만들기: 원본을 그린 뒤 60% 축소 + JPEG 저화질로 휴대폰 캡처를 흉내 낸다.
# 실행: python3 test/fixtures/photo/make-sheet.py  (글꼴: WenQuanYi Zen Hei)
from PIL import Image, ImageDraw, ImageFont
import os
F = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
img = Image.new('RGB', (720, 560), 'white'); d = ImageDraw.Draw(img)
t = ImageFont.truetype(F, 30); f = ImageFont.truetype(F, 24); c = ImageFont.truetype(F, 22)
d.text((30, 20), '퇴근길 버스 - 가짜가수 (Key: C)', font=t, fill='black')
rows = [[(30, 'C'), (200, 'Am')], '창 밖으로 노을이 지는 버스 안에서', [(30, 'F'), (230, 'G7')], '오늘 하루 수고한 나를 토닥여',
        [(30, 'C'), (160, 'E7'), (300, 'Am')], '흔들리는 손잡이 너머로 보이는', [(30, 'Dm7'), (200, 'G'), (330, 'C')], '우리 동네 불빛이 반가워']
y = 90
for r in rows:
    if isinstance(r, list):
        for x, n in r: d.text((x, y), n, font=c, fill=(200, 30, 100))
        y += 30
    else:
        d.text((30, y), r, font=f, fill='black'); y += 50
img = img.resize((int(img.width * 0.6), int(img.height * 0.6)))
img.save(os.path.join(os.path.dirname(__file__), 'sheet-lowres.jpg'), quality=45)
