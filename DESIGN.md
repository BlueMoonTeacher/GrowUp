---
name: "학급 성장 기록장"
description: "교사가 출결과 평가를 입력할 때 쓰는 화면의 반응형 배치와 표시 밀도"
colors:
  pine: "#10594d"
  active: "#08735c"
  focus: "#e1f5eb"
  missing: "#8c4d0a"
  ink: "#18372f"
  muted: "#475f57"
  rule: "#d7e4dd"
  canvas: "#f0f6f3"
  paper: "#ffffff"
typography:
  body:
    fontFamily: "\"Pretendard\", \"Apple SD Gothic Neo\", \"Malgun Gothic\", system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "-0.02em"
  title:
    fontFamily: "\"Pretendard\", \"Apple SD Gothic Neo\", \"Malgun Gothic\", system-ui, sans-serif"
    fontSize: "1.37em"
    fontWeight: 750
    letterSpacing: "-0.04em"
  label:
    fontFamily: "\"Pretendard\", \"Apple SD Gothic Neo\", \"Malgun Gothic\", system-ui, sans-serif"
    fontSize: "0.95em"
    fontWeight: 650
rounded:
  control: "8px"
  menu: "12px"
  roster: "13px"
  sheet: "14px"
spacing:
  compact: "10px"
  default: "16px"
  roomy: "20px"
components:
  button-primary:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "#073e34"
  button-primary-disabled:
    backgroundColor: "#e1ebe5"
    textColor: "#4f665e"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.pine}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    typography: "{typography.label}"
  input-note:
    rounded: "{rounded.control}"
    padding: "10px 12px"
    textColor: "{colors.ink}"
  navigation:
    backgroundColor: "{colors.pine}"
    textColor: "#d0e8de"
  sheet:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.sheet}"
  level-selected:
    backgroundColor: "{colors.active}"
    textColor: "{colors.paper}"
    size: "1.54em"
---

# 학급 성장 기록장

## Overview

짙은 녹색 상단 메뉴에서 업무를 고르면 학생 명단과 기록이 흰 바탕에 표시된다. 표시 설정에서 글자 크기와 행 간격을 함께 조절할 수 있다.

- 학급과 다섯 업무를 표시하는 상단 메뉴
- 학생 이름과 입력 칸을 함께 강조하는 행
- 창 크기에 맞추는 자동 설정과 두 가지 수동 밀도

## Colors

짙은 솔잎색은 주 메뉴와 저장 버튼에, 선명한 녹색은 현재 탭과 평가 선택 표시에 쓴다. 옅은 민트색은 현재 입력 중인 행을 가리킨다. 미입력 학생은 이름 옆에 갈색으로 ‘미입력’이라고 적는다.

과목은 기초 시간표에서 지정한 색을 우선한다. 미입력 현황의 과목명, 수업계획의 교시와 과목 선택 칸에 같은 색을 적용한다. 밝은 바탕에 어두운 글자로 과목명과 교시 번호를 함께 표시한다.

학생 번호와 성별 표시는 등록 정보에 따라 남학생은 파란색, 여학생은 짙은 분홍색으로 표시한다. 성별이 비어 있으면 중립색을 쓴다. 학생 이름과 인쇄 양식은 기존 글자색을 유지한다.

## Typography

Pretendard가 설치돼 있으면 먼저 쓰고, 기기에 따라 Apple SD Gothic Neo와 맑은 고딕을 차례로 적용한다. 본문 크기를 기준으로 제목과 버튼 글자를 조정한다. 학생 번호는 자릿수가 같을 때 나란히 정렬한다.

## Layout

아래 표는 브라우저 기본 글자 크기가 16px일 때의 기준이다.

| 표시 밀도 | 본문 | 기본 행 높이 | 조작부 높이 | 구역 간격 |
|---|---:|---:|---:|---:|
| 자동 · 기본 | 17px | 44px | 40px | 16px |
| 자동 · 큰 창 | 18px | 50px | 44px | 20px |
| 자동 · 작은 창 | 16px | 37px | 38px | 10px |
| 넓게 | 19px | 54px | 46px | 20px |
| 촘촘하게 | 16px | 36px | 36px | 10px |

자동 모드에서 너비 1550px 이상이면서 높이 930px 이상이거나 높이가 1300px 이상이면 큰 창 기준을 쓴다. 높이 840px 이하 또는 너비 720px 이하에서는 작은 창 기준이 우선한다. 너비 767px 이하에서는 모든 모드의 구역 간격이 10px이다.

- 너비 1220px 이하에서는 생활기록과 개별 출결의 학생 목록을 선택 상자로 바꾼다. 980px 이하에서는 주 메뉴를 둘째 줄로 옮긴다.
- 학생평가 명단 영역이 940px 이상이고 너비가 높이의 85%를 넘으면 명단을 두 열로 나눈다. 창 너비가 1600px 이상이면 평가 기준을 기본으로 펼친다.
- 미입력 현황은 오른쪽에 선택한 평가의 명단과 입력 버튼을 표시한다. 너비 1150px 이하 또는 높이 530px 이하에서는 해당 평가 바로 아래에 표시한다.
- 세특 관리에서는 학생 번호, 이름, 기록, 작업 버튼을 한 행에 둔다. 너비 1650px 이상이면 명단을 두 열로 나누고 720px 이하에서는 기록을 이름 아래에 표시한다.
- 좌우 바깥 여백은 창 너비와 표시 밀도에 따라 14~20px로 둔다. 너비 767px 이하에서는 10px로 줄인다. 스크롤바는 숨기고 터치와 트랙패드, 휠, 키보드로 스크롤할 수 있게 한다.
- 세로 화면에서는 급식을 생활기록 아래에 둔다. 너비 768px 이상에서는 오늘의 식단과 다른 날짜 식단을 나란히 표시한다.
- 월별 출결표는 날짜마다 최소 24px을 확보한다. 31일인 달에는 표 영역이 950px보다 좁아지면 전반과 후반을 나눠 보여 준다.

## Elevation & Depth

명단은 흰 바탕과 가는 경계선으로 구분한다. 표시 설정 메뉴와 좁은 화면 위에 펼치는 평가 기준에 그림자를 준다.

## Shapes

입력란과 버튼의 모서리는 작게 둥글리고 명단과 출결표의 바깥 모서리는 더 크게 둥글린다. 성취수준 선택 칸은 원형이다.

## Components

- **성장 로고**는 흙에서 새싹이 돋고 물을 받아 자란 뒤 햇살 아래 꽃을 피우는 여섯 단계를 12초마다 반복한다. 기기에서 동작 줄이기를 설정하면 꽃이 핀 모습으로 유지한다.

- **업무 메뉴**에서 현재 탭에는 밝은 민트색 밑줄을, 흰 바탕의 하위 탭에는 녹색 밑줄을 긋는다.
- **저장 버튼**은 변경이 있을 때 짙은 녹색으로 활성화한다. 변경 건수는 버튼 곁에 표시한다.
- **학생평가**에서 방향키로 칸을 이동하면 이름과 입력 칸을 한 줄로 강조한다. 선택한 칸에는 흰 체크 표시가 들어간다.
- **과목 선택**은 흰 배경에 17px 이상의 글자로 목록을 표시한다. 긴 과목명은 줄을 바꿔 표시하고 방향키와 Enter로 선택한다.
- **출결표**를 스크롤할 때에는 날짜 머리글과 학생 번호, 이름을 고정한다.

## Do's and Don'ts

- 선택한 메뉴는 굵은 글자와 밑줄로 함께 표시한다.
- 학생 번호와 날짜에는 폭이 일정한 숫자를 쓴다.
- 미입력 상태는 글자나 인원수로 표시한다. 장식용 이모지는 쓰지 않는다.
- 평가표 열 수를 기기 이름만으로 결정하지 않는다.
