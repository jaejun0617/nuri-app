# 커뮤니티 일반 앱 후보와 격리 알림 검증

기준 커밋 `fb95837`에서 일반 앱 후보를 따로 선별했다. 기존 격리 작업본은 보존했다. 소스 검사에서 걸렸던 17개를 일괄 추가하지 않았다.

| 처리 | 파일 |
| --- | --- |
| 격리에서만 사용, 제품 미포함 (2) | CommunityProtectedQaNavigator, protectedQa |
| 다른 변경 묶음, 제품 미포함 (4) | pollBuild(구 투표 단독 경로), CommunityCommentBubbleIcon(댓글 하단 시안), CommunityActivityAvatar, activityArtworkImage |
| 제품 계약 또는 제품 UI로 선별 (11) | submission, CommunityProtectedCommentsContent, pollDraft, CommunityPollEditor, CommunityAuthorVisibilityFields, CommunityDiscussionAvatar, CommunityPostPoll, submissionDiscussion, CommunityPhotoAttachmentIcon, CommunityPollIcon, poll |

새 작성·조회는 검증된 앱 설정의 서버 주소를 사용한다. 보호 상세와 댓글은 기존 공개 상세·댓글로 대체 조회하지 않는다. 일반 앱의 보호 기능 스위치는 꺼져 있고, 운영 계약 확인 없이 열지 않는다. 사내 로그인 화면, 루프백 주소, QA 미디어, 격리 전용 SQL, 알림 실험 트리거를 제품에 넣지 않았다.

N15 격리에서 실제 Auth 사용자 네 명으로 보호 글에 댓글, 직접 답글, 답글에 대한 답글을 작성했다. 각각 글쓴이, 원댓글 작성자, 실제 답글 대상에게 인앱 알림이 한 건씩 보였다. 세 알림에 대해 다른 세 계정의 상세 요청 9건은 모두 404였고, 제삼자의 목록은 비어 있었다. 알림에 실제 이름·사용자 ID·본문·글 또는 댓글 ID가 없었고, 상세 대상은 일반 알림 상세, 부가 데이터는 빈 객체였다. 자기 댓글 및 동일 요청 재실행은 추가 알림이 없었다. 양방향 차단 시 댓글 쓰기는 거절됐다. 기기 푸시 작업은 0건. 검증 후 합성 글·계정·요청을 제거했다.

이 결과는 격리에서 **알림 생성 시점의 수신자 선택 및 인앱 목록·상세**를 확인한 것이다. OS 푸시, 기존 알림의 차단 후 소급 삭제, 운영 알림 적용을 뜻하지 않는다. S25 설치는 별도 승인 대상이다.

로컬 점검표: 제품 소스 검사(상대 참조·비밀값 패턴), TypeScript, ESLint, Jest 389개 스위트 4,946개 테스트 모두 통과했다. 이 결과에는 원격 CI, 서명 빌드, 설치가 포함되지 않는다.
