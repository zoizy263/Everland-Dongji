V7 — V6 공간 및 겨울 렌더링 유지. 입력 UI, 팥, 클릭 액막이 제거.
VS Code에서 이 폴더를 열고 npx.cmd vite 실행. 기본 상태는 조명 ON, 감정 오브젝트 없음.
브라우저 콘솔 또는 통합 코드에서:
window.everlandLighting.darken() // 순차 소등
window.everlandLighting.setAll(true) // 전체 점등
window.everlandLighting.setZone(1,true) // 구역별 점등 (0~3)
window.everlandMap.setEmotions(['두려움','불안','걱정','아쉬움']) // 검은 안개 구체 최대 4개
window.everlandMap.getEmotions() // 위치 및 상태
window.everlandMap.removeEmotion(0) // 손 인식 코드에서 호출, 해당 구역 점등
window.everlandMap.clearMarkers() // 감정 제거 (조명 상태 유지)
everland:ready, everland:complete 이벤트 사용 가능.
기존 웹사이트 및 손 인식 코드는 별도 통합 필요. CDN 인터넷 연결 필요.
