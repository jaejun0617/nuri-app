# 커뮤니티 목록·상세·댓글 UI 명세

<a id="social01-private-reads"></a>
## 12/04 SOCIAL-01: 본인 활동 조회

기존 앱은 피드·검색 RPC, 단건 상세 RPC, 글별 댓글 조회를 사용한다. 셋 모두 본인 활동 색인이 아니다. [조회 정의](../../supabase/migrations/20261204090000_community_my_activity.sql)는 원본을 복제하지 않고 로그인 주체, 호출자 RLS, 기존 원문 가시성 함수를 사용한다. 게시글의 누적 댓글 수는 반환하지 않는다.

로컬 격리 PostgreSQL에서 [합성 행 검증](../../supabase/tests/20261204090000_community_my_activity.sql)을 실행했다. 읽기 시 역할은 authenticated, 사용자 식별은 DB 시험용 claims로 설정했다. A/B가 다른 세션으로 실제 로그인한 HTTP 시험은 아니다.

| 조회 주체와 조건 | 내 글 | 내 댓글 | 댓글을 단 글 |
| --- | ---: | ---: | ---: |
| A: 삭제된 자기 글, 양방향 각각의 차단 원문, B 글에 작성한 댓글 두 개 | 1 | 2 | 1 |
| B: 같은 원문에 작성한 자기 댓글 한 개 | 1 | 1 | 1 |
| B가 A를 추가 차단한 뒤 다시 A로 조회 | 1 | 0 | 0 |

각 목록의 반환값을 기대한 제목·본문 또는 댓글 문구와 비교했다. 첫 시험은 삭제 합성 행의 상태와 삭제일이 맞지 않아 입력 단계에서 중단됐고 자료를 고친 뒤 통과했다. 마지막에 트랜잭션을 되돌렸다. 이 DB 시험만으로 앱·HTTP·운영을 수락하지 않았다.

### 4순위 전체 진행률: 6/6 (100%, 격리 수락)

아래 여섯 묶음은 같은 비중이다. 각 회차 종료 시 완료 묶음 수·백분율·새 증거·다음 미확인 조건을 함께 보고한다. 부분 구현이나 자동검사를 실기기 PASS로 올리지 않는다. 운영 배포와 공개활동은 분모에서 제외한다.

| 묶음 | 판정 | 근거 또는 남은 조건 |
| --- | --- | --- |
| 1. 두 진입점과 기본·크게 시안 | 승인 | PO 승인. 전체메뉴 커뮤니티 바로 아래 행, 커뮤니티 소개와 필터 사이 보조 링크. |
| 2. 세 목록의 소유권·원문 가시성 | PASS (격리 DB) | 위 합성 자료로 삭제·양방향 차단·부모 글 중복 제거 결과 대조. |
| 3. 로그인 주체별 조회·페이지 경계 | PASS (격리 HTTP) | 두 실제 격리 로그인으로 A→B→A. 내 글·내 댓글·댓글을 단 글은 각각 1·9·1 → 1·1·1 → 1·9·1. 두 행씩 읽은 결과의 ID·순서를 한 번에 조회한 결과와 대조. |
| 4. S25 두 진입점과 세 목록 | PASS | 12/05 A: 기본 크기 커뮤니티 진입과 크게 전체메뉴 진입 각각에서 세 탭에 본인 합성 행 표시. |
| 5. S25 페이지 이동·계정 전환 | PASS | A → C → A. C의 내 글 다음 페이지까지 기대 순서와 대조, 댓글 두 탭은 빈 상태. A 복귀 후 세 목록에서 A 자료 복원. |
| 6. 원문·댓글 위치 이동 및 복귀 | PASS | 세 탭의 원문·댓글 목적지와 Back 확인. 세 탭 및 두 번째 페이지의 진입 전·복귀 후 텍스트와 좌표가 각각 일치. |

12/07 원장 대조: 12/05 S25 격리 원본 `~/.codex/n15-local/social-ui.ufJjtkl1/1205-*` (화면 캡처와 좌표 기록 25쌍), `roundtrip05.py` 및 `owner-return05.py`. 같은 실기기 시험을 반복하지 않았다. 아래 12/04의 3/6과 연결 실패는 당시 결과다. 이 판정은 일반 앱 기능 활성화나 운영 DB 반영이 아니다.

최초 HTTP 조회는 두 계정 모두 세 조회 정의가 없어 실패했다. 격리 DB에 기존 조회 정의를 적용한 뒤 같은 계정들로 [HTTP 대조](../../scripts/qa/author/check-my-activity.cjs) 및 DB 시험을 재실행했다. 일반 앱에는 진입점을 열지 않았다. 화면은 늦게 도착한 이전 요청·오류 재시도·세 목록의 목적지를 [자동검사](../../__tests__/communityMyActivity.test.js)로 확인했다. 타입 검사 통과, 화면·탭 회귀 9/9, 격리 경계 검사 10/10. 빌드 볼륨 22.67 GiB로 25 GiB 미달: 이번 후보의 S25 설치·캡처 없음. 운영 접근 없음.

#### 12/04 S25 탭 문구

탭 이름은 **내 글 · 내 댓글 · 댓글 단 글**이다. 마지막 탭은 댓글 자체가 아니라 내가 댓글을 남긴 원문 게시글 목록이다. 이름만 줄였고 조회 범위와 기존 글의 공개 여부는 바꾸지 않았다.

S25 격리 APK `bd0bc8a90987`의 기본 크기에서 이전 ‘댓글을 단 게시글’ 텍스트 높이는 144px, ‘내 글’은 72px였다. 수정 APK `d536c43e3191`에서 ‘댓글 단 글’ 텍스트는 기본 y=357~429(72px), 크게 y=372~480(108px)로 각각 옆의 두 탭과 동일한 한 줄이었다. 증거: 로컬 `~/.codex/n15-local/social-ui.ufJjtkl1/{first-error,basic-label,large-label}.png`. 이 캡처에서 목록 본문은 오류 상태이므로 데이터 조회 PASS로 쓰지 않는다.

#### 12/04 커뮤니티 상단 배경과 뒤로가기

S25 격리 설치 APK `4e8c8a1ac9bc`에서 기본·크게 모두 커뮤니티 → 내 글과 댓글 → 상단 뒤로가기 아이콘 → 커뮤니티 복귀를 확인했다. 세 탭은 각 크기에서 같은 높이의 한 줄로 표시됐다. 목록 배경을 바꾸지 않고 상단의 불투명 바탕만 제거했다. 두 글자 크기 모두 x=10px의 y=315·330px(상단)과 y=430px(목록)에서 변경 전에는 각각 #F1F5F8과 #F7F9FB, 변경 후에는 세 지점 모두 #F7F9FB였다. 전후 캡처: 로컬 `~/.codex/n15-local/social-ui.ufJjtkl1/`의 `{기본,크게}-feed-entry.png`, `new-feed-{기본,크게}.png`, `new-activity-{기본,크게}.png`.

이 후보의 내 글 조회는 앱 네트워크 오류로 끝났고 격리 중계에는 해당 목록 요청이 도착하지 않았다. 연결 실패 원인은 아직 특정하지 못했다. 시각 변경과 뒤로가기만 수락하며 화면의 본인 자료·계정 전환·원문 복귀는 수락하지 않는다.

<a id="a32-reply-ime-1130"></a>
## 11/30 COM-01 A32 실물: 답글 입력과 첫 Back

일반 후보 `8092b1e`, SM-A325N. PO가 연 글에서 전체 댓글(원댓글 1개·답글 2개)로 진입했다. 최초 입력란은 비어 있었다. 마지막이자 유일한 원댓글의 답글쓰기를 누른 뒤 IME 표시 상태에서 원댓글 본문 y=569~767px와 답글 입력란 y=1224~1356px가 함께 보였다. 시험 문구를 입력한 뒤 시스템 Back 1회: IME 숨김, 동일 댓글 화면·답글 대상·문구 유지, 입력란 y=2106~2176px로 최초 위치와 일치. 추가 하단 공백 없음. 시험 초안만 버린 뒤 빈 입력란·댓글 수 3 재확인. 실제 전송·사진 변경 없음. 이 조건은 PASS이며 긴 목록의 스크롤 끝 배치는 이번 실측이 아니다.

기준일: 2026-07-22

## 1. 목적

- 목록은 이미지 피드가 아니라 게시판형 정보 탐색 화면으로 운영한다.
- 제목, 작성 맥락, 조회·좋아요·댓글 수를 짧은 시간에 비교할 수 있어야 한다.
- 상세는 게시글 본문과 댓글 흐름을 분리하고, 댓글과 1-depth 답글의 관계를 명확하게 보여준다.
- 디자인 변경으로 moderation, soft delete, cursor pagination, cache invalidation 계약을 약화하지 않는다.

## 2. 목록 구조

- 헤더: 뒤로가기, `커뮤니티` 제목, 우측 글쓰기 아이콘.
- 상단: 고정 폭 카테고리 탭. 목록 scan을 방해하는 배너와 중복 섹션 소개는 두지 않는다.
- 카테고리: `전체`, `질문`, `팁 공유`, `일상`, `정보`.
- 게시글 row:
  - 제목과 같은 20dp 행에서 수직 중앙 정렬한 텍스트·이미지 유형 아이콘
  - 한 줄 제목과 ellipsis
  - 카테고리, 작성자, KST 시각/날짜, 조회 수, 추천 수
  - 우측 고정 폭 댓글 수 rail
- row는 62dp 이상, 세로 padding 8dp를 사용하고 1px 중립 divider로 각 글의 경계를 분명히 한다.
- 실제 이미지는 목록에서 렌더링하지 않고 상세에서만 표시한다.
- row와 카테고리 탭은 최소 44px 터치 영역을 보장한다.

## 3. 목록 성능 계약

- `FlatList`와 memoized row를 사용한다.
- 목록 row마다 최신 댓글을 별도 조회하지 않는다. 100건 기준 N+1 요청을 만들지 않는다.
- cursor pagination을 유지하며 다음 페이지 로드 시 현재 스크롤 위치를 보존한다.
- 카테고리 변경과 명시적 refresh만 목록을 처음부터 다시 조회한다.
- 한 화면에서 9개 이상을 안정적으로 scan할 수 있게 초기 render batch를 12건으로 둔다.

## 4. 상세 구조

- 작성자/반려동물, 작성 시각, 조회 수, 카테고리, 제목, 본문, 이미지, 좋아요·신고 순서다.
- 게시글 소유자에게만 기존 수정·soft delete 메뉴를 노출한다.
- 다른 사용자에게는 신고 진입을 제공한다.
- hidden/private/deleted 게시글은 direct detail에서도 노출하지 않는다.
- hard delete는 사용하지 않는다.

## 5. 댓글·답글 구조

- 댓글 header는 `댓글 N`과 등록순 상태를 표시한다.
- top-level 댓글은 flat row와 얇은 divider로 구분한다.
- 답글은 왼쪽 guide line과 들여쓰기로 부모 댓글 아래에 표시한다.
- 답글 depth는 현재 서버 계약대로 1-depth만 허용한다.
- 게시글 작성자가 남긴 댓글과 답글은 다음을 모두 적용한다.
  - `글쓴이` badge
  - 선택 반려동물의 NURI accent color
  - 옅은 accent surface와 border
- 일반 댓글은 중립 surface를 사용해 글쓴이 댓글과 즉시 구분한다.
- 댓글·답글 삭제는 status/deleted_at 기반 soft update만 허용한다.

## 6. 입력·내비게이션

- 댓글 composer는 safe area와 Android keyboard 위에 유지한다.
- 입력창과 등록 CTA는 키보드에 가려지지 않아야 한다.
- Android back 1회는 keyboard를 닫고, 다음 back은 상세에서 목록으로 복귀한다.
- 답글 작성 상태는 banner로 대상을 표시하고 취소할 수 있어야 한다.
- 제출 중 중복 submit을 차단한다.

## 7. 상태 UI

- 초기 로딩: 중앙 또는 section 로딩 indicator.
- 페이지 로딩: list footer indicator.
- 빈 상태: 작성 진입이 가능한 안내와 CTA.
- 오류: 사용자용 안정 메시지와 재시도.
- 숨김 콘텐츠: feed, 검색, direct detail에서 제외한다.

## 8. Controlled QA fixture

- script: `scripts/qa/community-design-fixtures.js`
- package command: `corepack yarn qa:community-design -- <audit|seed|soft-hide|restore>`
- 쓰기 작업은 `NURI_ENABLE_COMMUNITY_DESIGN_QA=true`와 server-only Supabase 환경이 모두 있어야 실행된다.
- fixture 제목 prefix는 `[QA 커뮤니티 리디자인 #NNN]`이다.
- 기본 dataset:
  - 게시글 100건
  - top-level 댓글 200건
  - 1-depth 글쓴이 답글 100건
- 게시글은 고정 QA 계정 `adminQA`, 일반 댓글은 분리된 controlled QA 계정으로 작성한다.
- fixture 생성은 실제 authenticated session과 기존 RLS/content policy를 통과한다.
- cleanup은 정확한 prefix와 허용된 owner를 확인한 뒤 soft-hide/restore만 수행한다.
- password, access token, service role key, provider identity는 출력하거나 저장하지 않는다.

## 9. 조회수·댓글 알림 계약

- 타인 조회는 `record_community_post_view` RPC가 6시간 viewer window당 1회만 증가시킨다.
- 글쓴이 본인 조회는 증가하지 않고, 같은 타인의 즉시 재조회는 `deduped` 처리한다.
- 다른 사용자가 active 댓글을 작성하면 게시글 작성자의 `user_notifications`에 작성자 nickname과 게시글 제목을 포함한 인앱 알림을 생성한다.
- 답글은 부모 댓글 작성자에게 알리고, 본인 댓글·답글에는 알림을 만들지 않는다.
- Home은 focus/cold start와 알림함 open 시 unread count를 읽어 bell badge에 표시한다.
- actual push dispatcher, broadcast, segment 발송은 연결하지 않는다.
- 댓글 수는 active/non-deleted 댓글과 답글을 합산한 파생 값이며 soft hide/restore와 대칭 동기화한다.
- E2E command: `corepack yarn qa:community-interactions -- <verify|cleanup>`.

## 10. 실서비스 데이터 보호

- 일반 사용자 게시글을 fixture cleanup 대상으로 포함하지 않는다.
- 기존 QA 게시글 정리가 필요하면 운영자 approval, audit, conflict-safe soft-hide 경로를 사용한다.
- 사용자·게시글·댓글 hard delete와 production 일괄 수정은 금지한다.
- 알림·파생 집계 migration은 additive trigger만 허용하고 원본 게시글·댓글을 삭제하지 않는다.

## 11. 완료 기준

- 100건 cursor pagination에서 scroll jump와 반복 fetch가 없다.
- 글쓴이 댓글과 답글이 일반 댓글과 시각적으로 구분된다.
- 댓글 keyboard, Android back, 목록 복귀가 정상이다.
- hidden content read-path와 moderation 계약이 유지된다.
- 분리된 controlled user 첫 조회 `+1`, 반복 조회 `+0`이 확인된다.
- 분리된 controlled user 댓글이 `adminQA` Home badge와 알림함에 표시되고 QA 후 soft cleanup된다.
- typecheck, lint, 전체 tests, release build, Android visual smoke, refined logcat을 통과한다.
