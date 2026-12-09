/**
 * 화면 렌더링 중 예외가 나도 흰 화면이 되지 않게 막는 경계.
 * 오류 내용(스택·로그 문자열)은 화면에 그대로 내보이지 않는다 — 로그 일부가 섞여 있을 수 있어서다.
 */
import { Component, type ReactNode } from 'react';
import { Icon } from '../common/Icon';
import { Button } from '../common/ui';

interface Props {
  children: ReactNode;
  /** [처음으로] 를 눌렀을 때. 없으면 페이지를 새로 불러온다. */
  onReset?: () => void;
}

interface State {
  failed: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  // componentDidCatch 로 오류를 수집·전송하지 않는다 (Zero External Network).

  private reset = () => {
    if (this.props.onReset) {
      this.setState({ failed: false });
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="safe-x flex min-h-dvh items-start justify-center pt-[12vh]">
        <section className="part-card w-full max-w-md p-6" role="alert" data-testid="crash">
          <span className="grid size-12 place-items-center rounded-2xl bg-[var(--critical-track)] text-critical-ink">
            <Icon name="alert" className="size-6" />
          </span>
          <h1 className="mt-4 text-[21px] font-extrabold tracking-tight">화면을 표시하지 못했습니다</h1>
          <p className="mt-3 text-[14px] leading-[1.6] text-ink-2">
            결과를 그리는 중 예상하지 못한 문제가 생겼습니다. 분석 내용은 이 기기 밖으로 나가지 않았고, 처음 화면으로 돌아가면 다시 시도할 수 있습니다.
          </p>
          <div className="mt-6">
            <Button variant="primary" icon="refresh" onClick={this.reset}>
              처음으로
            </Button>
          </div>
        </section>
      </div>
    );
  }
}
