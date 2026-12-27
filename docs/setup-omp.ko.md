# 준비: omp로 사용하기

[English](setup-omp.md) · [日本語](setup-omp.ja.md) · [简体中文](setup-omp.zh-CN.md) · [Claude Code로 사용하는 경우](setup-claude.ko.md) · [Codex로 사용하는 경우](setup-codex.ko.md) · [README](../README.ko.md)

Charakuru를 omp로 사용하기 위한 준비입니다. omp는 키트의 `AGENTS.md`를 읽습니다. Skills를 omp에 설치할 필요는 없습니다(요청할 때마다 키트의 `skills/` 안을 직접 읽습니다).

## 1. 준비할 것

| | 용도 |
| --- | --- |
| **Node.js 22 이상** | 앱을 실행합니다. [nodejs.org](https://nodejs.org/)의 LTS 버전을 설치합니다. |
| **Blender 5.2 이상** | 뼈대·흔들림 부위·표정·VRM 내보내기에 에이전트가 사용합니다. 키트가 자동으로 찾습니다. 찾지 못하면 Blender의 위치를 에이전트에게 알려 주세요. |
| **VRM Add-on for Blender** | Blender에서 VRM을 다루기 위한 애드온입니다. Blender의 확장 기능에서 설치합니다. |
| **omp** | 제작을 맡는 에이전트입니다. 이미지는 자신의 이미지 생성으로 만듭니다. [oh-my-pi](https://github.com/can1357/oh-my-pi)에서 설치합니다. |
| **Tripo Studio 계정** | 3D 모델 생성·분할·텍스처·뼈대 작업에 사용합니다(아래 2). |

표정 마무리나 자유 요청에서는 에이전트가 Blender 화면을 보고 조작할 수 있습니다(Computer Use). omp에서 사용할 수 있다면 Blender 조작을 허용해 주세요.

## 2. Tripo Studio MCP 추가 및 로그인

모델의 생성·분할·텍스처·뼈대 작업은 Tripo Studio MCP로 합니다(브라우저 화면은 조작하지 않습니다). 다음 단계는 Tripo 공식 안내([Tripo-Studio-MCP](https://github.com/Tripo-Developer/Tripo-Studio-MCP))에 적힌 내용입니다.

1. omp를 실행하고 입력창에서 다음을 실행합니다(`user` 스코프로 omp의 사용자 수준 MCP 설정에 추가합니다).

   ```text
   /mcp add tripo --scope user --url https://msapi.tripo3d.ai/mcp --transport http
   ```

2. 열린 브라우저에서 Tripo 계정에 로그인합니다. 브라우저가 열리지 않으면 `/mcp add`를 다시 실행합니다. 이미 등록되어 있으면 omp에서 `/mcp reauth tripo`를 실행합니다.
3. `/mcp list`로 연결을 확인하거나, 새 대화를 열어 "Tripo Studio MCP로 최근 모델 목록을 보여 줘"라고 요청합니다. 목록이 돌아오면 연결된 것입니다(새 계정에서는 빈 목록이어도 정상입니다).

omp의 사용자 수준 MCP 설정 파일을 직접 편집해도 됩니다.

```json
{
  "mcpServers": {
    "tripo": { "type": "http", "url": "https://msapi.tripo3d.ai/mcp" }
  }
}
```

그다음 omp에서 `/mcp reauth tripo`를 실행해 로그인합니다.

- Tripo Studio MCP는 **개인 계정**으로 사용합니다. 팀(워크스페이스) 자산이나 API 키(OpenAPI)와는 별개입니다.
- 생성·Smart UV·텍스처에는 Tripo 크레딧을 사용합니다. 플랜에 따라 쓸 수 없는 기능이 있습니다. 에이전트가 플랜이나 크레딧 부족을 알려 오면 Tripo Studio에서 플랜을 확인해 주세요. 에이전트가 플랜이나 크레딧을 구매하지는 않습니다.
- Tripo 공식 Skill(`tripo-studio-mcp`)은 설치하지 않아도 제작할 수 있습니다(키트의 `tripo-agent-workflow`가 호출 방법과 순서를 가지고 있습니다).

## 3. 이미지 만드는 방법

omp에는 내장 이미지 생성이 없으므로 Charakuru는 omp에 "내 이미지 생성"을 사용합니다. omp일 때는 앱에 이미지 만드는 방법 선택이 표시되지 않습니다. 처음 이미지를 요청할 때 omp가 만드는 방법을 묻습니다. 사용자가 이미지를 만들어 건네거나, 지정한 서비스를 omp가 조작하게 할 수 있습니다. 추가 준비는 필요 없습니다.

## 4. 실행하기

- 압축을 푼 폴더의 `start-windows.cmd`(Windows) 또는 `start-mac.command`(macOS)를 더블클릭합니다. 앱이 시작되고 브라우저에서 열립니다.
  - 이미 실행 중이면 두 번째를 띄우지 않고 같은 앱을 엽니다.
  - 기본 포트를 다른 앱에서 사용 중이면 다음 빈 번호를 사용합니다.
  - Node.js가 없거나 22보다 오래되었으면 그 사실을 표시하고 멈춥니다.
  - 함께 열리는 창을 닫으면 앱도 종료됩니다.
- **macOS인 경우**: 다운로드한 ZIP에서 푼 `start-mac.command`는 처음에 "개발자를 확인할 수 없음"으로 막힐 수 있습니다. Finder에서 오른쪽 클릭(Control＋클릭) → "열기"로 엽니다. 열리지 않으면 터미널에서 `chmod +x start-mac.command`를 실행한 뒤 다시 엽니다.
- 처음 한 번만 에이전트를 묻습니다. **omp**를 고릅니다.

## 5. 요청하기

1. omp에서 **키트 폴더**를 열어 둡니다(요청문의 명령은 키트 폴더에서 실행합니다).
2. 앱에서 단계의 요청 버튼을 누르고 "요청문 복사"를 누릅니다.
3. omp 채팅에 붙여넣어 보냅니다. 에이전트는 요청문의 명령을 실행하고, 그 출력에 있는 지시문과 Skill을 읽고 작업합니다. 진행 상황은 앱에 표시됩니다.
4. 에이전트가 명령 실행이나 Blender 조작의 허가를 요청하면 내용을 확인하고 허용합니다.

앱이 실행되고 있지 않으면 에이전트는 "앱이 실행되고 있지 않습니다"라고 알리고 멈춥니다. 앱을 실행한 뒤 같은 요청문을 다시 보내 주세요.
