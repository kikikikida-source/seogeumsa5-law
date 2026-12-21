# 서금사5구역 법전 (seogeumsa5-law)

서금사5구역 조합원을 위한 독립 법전 웹앱입니다.

- **조합정관** 71조 + 부칙
- **도시 및 주거환경정비법** 167조
- **같은 법 시행령** 122조
- **부산광역시 도시 및 주거환경정비 조례** 81조 + 부칙 15건
- **정관↔도정법 대조** 54쌍 · **실무 적법 체크** 38항목
- 통합 검색, 주제 칩, 북마크, 글자 크기 3단계, 라이트/다크, 딥링크(`?doc=c45`, `?doc=l29`, `?doc=d46`, `?doc=o35`), PWA(홈 화면 추가·오프라인)

## 주소

- https://kikikikida-source.github.io/seogeumsa5-law/
- 예: https://kikikikida-source.github.io/seogeumsa5-law/?doc=c45

## 구조

```
index.html          앱 화면
css/app.css         스타일 (라이트/다크·모바일 우선·PC 반응형)
js/app.js           데이터 색인, 검색, 조문 줄바꿈 포맷, 라우팅, 북마크
data/charter-law.json  법전 데이터 (조합정관·도정법·시행령·부산조례·대조·체크)
manifest.json / sw.js  PWA
assets/             앱 아이콘 (SVG + PNG 192·512)
```

데이터 출처: 국가법령정보센터(law.go.kr) 현행 조문 및 (251207) 조합정관 의결본. 참고용 자료이며 개별 사안은 법률 전문가의 자문을 받으세요.
